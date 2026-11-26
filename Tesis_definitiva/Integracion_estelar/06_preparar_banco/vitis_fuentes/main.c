#include "xparameters.h"
#include "xuartps.h"
#include "xscugic.h"
#include "xil_exception.h"
#include "xil_io.h"
#include "xgpiops.h"

#define UART_PC XPAR_XUARTPS_0_BASEADDR
#define UART_FPGA XPAR_XUARTPS_1_BASEADDR
#define INTERRUPCION_UART_FPGA ((XPAR_XUARTPS_1_INTERRUPTS & 0xfffU) + 32U)
#define CAPACIDAD_COLA 262144U
#define MASCARA_COLA (CAPACIDAD_COLA - 1U)
#define ERRORES_UART (XUARTPS_IXR_OVER | XUARTPS_IXR_FRAMING | XUARTPS_IXR_PARITY)
#define INTERRUPCIONES_UART (ERRORES_UART | XUARTPS_IXR_RXOVR | XUARTPS_IXR_TOUT)
#define TIMER_BAJO 0xf8f00200U
#define TIMER_ALTO 0xf8f00204U
#define TIMER_CONTROL 0xf8f00208U
#define PIN_DISPARO 54U
#define BANCO_EMIO 2U

static XUartPs uart_pc;
static XUartPs uart_fpga;
static XScuGic controlador_interrupciones;
static XGpioPs gpio;
static volatile u8 cola[CAPACIDAD_COLA];
static volatile u32 escritura;
static volatile u32 lectura;
static volatile u32 errores_uart;
static volatile u32 bytes_descartados;

static void enviar_texto(const char *texto)
{
    while (*texto != '\0') {
        XUartPs_SendByte(UART_PC, (u8)*texto);
        ++texto;
    }
}

static u64 leer_reloj(void)
{
    u32 alto, bajo;
    do {
        alto = Xil_In32(TIMER_ALTO);
        bajo = Xil_In32(TIMER_BAJO);
    } while (alto != Xil_In32(TIMER_ALTO));
    return ((u64)alto << 32) | bajo;
}

static void enviar_numero(u32 valor)
{
    char digitos[10];
    unsigned cantidad = 0;
    do {
        digitos[cantidad++] = (char)('0' + valor % 10U);
        valor /= 10U;
    } while (valor != 0U);
    while (cantidad != 0U) XUartPs_SendByte(UART_PC, (u8)digitos[--cantidad]);
}

static void recibir_uart_fpga(void *contexto)
{
    u32 pendientes = XUartPs_ReadReg(UART_FPGA, XUARTPS_ISR_OFFSET);
    (void)contexto;
    XUartPs_WriteReg(UART_FPGA, XUARTPS_ISR_OFFSET, pendientes);
    if (pendientes & ERRORES_UART)
        ++errores_uart;

    while (XUartPs_IsReceiveData(UART_FPGA)) {
        u8 byte = (u8)XUartPs_ReadReg(UART_FPGA, XUARTPS_FIFO_OFFSET);
        u32 siguiente = (escritura + 1U) & MASCARA_COLA;
        if (siguiente == lectura) {
            ++bytes_descartados;
        } else {
            cola[escritura] = byte;
            __asm__ volatile ("dmb sy" ::: "memory");
            escritura = siguiente;
        }
    }
    if (pendientes & XUARTPS_IXR_TOUT) {
        u32 control = XUartPs_ReadReg(UART_FPGA, XUARTPS_CR_OFFSET);
        XUartPs_WriteReg(UART_FPGA, XUARTPS_CR_OFFSET, control | XUARTPS_CR_TORST);
    }
}

static int configurar_uart(XUartPs *uart, UINTPTR direccion, u32 baudios)
{
    XUartPs_Config *configuracion = XUartPs_LookupConfig(direccion);
    XUartPsFormat formato = {baudios, XUARTPS_FORMAT_8_BITS,
        XUARTPS_FORMAT_NO_PARITY, XUARTPS_FORMAT_1_STOP_BIT};
    if (!configuracion ||
        XUartPs_CfgInitialize(uart, configuracion, direccion) != XST_SUCCESS)
        return XST_FAILURE;
    XUartPs_SetInterruptMask(uart, 0U);
    XUartPs_SetOperMode(uart, XUARTPS_OPER_MODE_NORMAL);
    return XUartPs_SetDataFormat(uart, &formato);
}

static int configurar_interrupciones(void)
{
    XScuGic_Config *configuracion = XScuGic_LookupConfig(XPAR_XSCUGIC_0_BASEADDR);
    if (!configuracion || XScuGic_CfgInitialize(&controlador_interrupciones,
        configuracion, configuracion->CpuBaseAddress) != XST_SUCCESS)
        return XST_FAILURE;

    Xil_ExceptionInit();
    Xil_ExceptionRegisterHandler(XIL_EXCEPTION_ID_INT,
        (Xil_ExceptionHandler)XScuGic_InterruptHandler, &controlador_interrupciones);
    if (XScuGic_Connect(&controlador_interrupciones, INTERRUPCION_UART_FPGA,
        recibir_uart_fpga, 0) != XST_SUCCESS)
        return XST_FAILURE;

    XScuGic_SetPriorityTriggerType(&controlador_interrupciones, INTERRUPCION_UART_FPGA, 0xa0U, 1U);
    XUartPs_SetFifoThreshold(&uart_fpga, 16U);
    XUartPs_SetRecvTimeout(&uart_fpga, 8U);
    XUartPs_WriteReg(UART_FPGA, XUARTPS_ISR_OFFSET, XUARTPS_IXR_MASK);
    XScuGic_Enable(&controlador_interrupciones, INTERRUPCION_UART_FPGA);
    XUartPs_SetInterruptMask(&uart_fpga, INTERRUPCIONES_UART);
    Xil_ExceptionEnable();
    return XST_SUCCESS;
}

static int configurar_disparo(void)
{
    XGpioPs_Config *configuracion = XGpioPs_LookupConfig(XPAR_XGPIOPS_0_BASEADDR);
    if (!configuracion || XGpioPs_CfgInitialize(&gpio, configuracion,
        configuracion->BaseAddr) != XST_SUCCESS)
        return XST_FAILURE;
    XGpioPs_WritePin(&gpio, PIN_DISPARO, 0U);
    XGpioPs_SetDirectionPin(&gpio, PIN_DISPARO, 1U);
    XGpioPs_SetOutputEnablePin(&gpio, PIN_DISPARO, 1U);
    return XST_SUCCESS;
}

int main(void)
{
    u32 control_reloj = Xil_In32(TIMER_CONTROL);
    u64 por_ms = (u64)XPAR_CPU_CORE_CLOCK_FREQ_HZ /
        (2000U * (((control_reloj >> 8) & 255U) + 1U));
    u64 silencio = 30U * por_ms;
    u64 ultimo_byte;
    u64 fin_pulso = 0;
    u64 siguiente_disparo = 0;
    u64 vence_disparo = 0;
    int estado_pendiente = 0;

    Xil_Out32(TIMER_CONTROL, control_reloj | 1U);
    if (configurar_uart(&uart_pc, UART_PC, 115200U) != XST_SUCCESS)
        return XST_FAILURE;
    if (configurar_uart(&uart_fpga, UART_FPGA, 921600U) != XST_SUCCESS ||
        configurar_disparo() != XST_SUCCESS || configurar_interrupciones() != XST_SUCCESS) {
        enviar_texto("\r\nERROR UART1/GIC/GPIO\r\n");
        return XST_FAILURE;
    }

    ultimo_byte = leer_reloj();
    for (;;) {
        u64 ahora = leer_reloj();
        if (fin_pulso && ahora >= fin_pulso) {
            XGpioPs_WritePin(&gpio, PIN_DISPARO, 0U);
            fin_pulso = 0;
        }
        if (vence_disparo && ahora >= vence_disparo)
            vence_disparo = 0;
        if (XUartPs_IsReceiveData(UART_PC)) {
            u8 comando = (u8)XUartPs_ReadReg(UART_PC, XUARTPS_FIFO_OFFSET);
            if (comando == 's')
                estado_pendiente = 1;
            if (comando == 'c' && !vence_disparo)
                vence_disparo = ahora + 500U * por_ms;
        }
        if (lectura != escritura) {
            __asm__ volatile ("dmb sy" ::: "memory");
            u8 byte = cola[lectura];
            __asm__ volatile ("dmb sy" ::: "memory");
            lectura = (lectura + 1U) & MASCARA_COLA;
            XUartPs_SendByte(UART_PC, byte);
            ultimo_byte = leer_reloj();
        } else if (ahora - ultimo_byte >= silencio) {
            if (estado_pendiente) {
                enviar_texto("\r\nARM STG5 READY errores=");
                enviar_numero(errores_uart);
                enviar_texto(" descartados=");
                enviar_numero(bytes_descartados);
                enviar_texto(" disparo=1 diag=");
                enviar_numero(XGpioPs_Read(&gpio, BANCO_EMIO) & 31U);
                enviar_texto("\r\n");
                estado_pendiente = 0;
            }
            if (vence_disparo) {
                vence_disparo = 0;
                if (ahora < siguiente_disparo) {
                    enviar_texto("\r\nARM STG5 DISPARO OCUPADO\r\n");
                } else {
                    enviar_texto("\r\nARM STG5 DISPARO OK\r\n");
                    XGpioPs_WritePin(&gpio, PIN_DISPARO, 1U);
                    fin_pulso = leer_reloj() + silencio;
                    siguiente_disparo = fin_pulso + 1500U * por_ms;
                }
            }
        }
    }
}
