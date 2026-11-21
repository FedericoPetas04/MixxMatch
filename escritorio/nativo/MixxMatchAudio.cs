// =========================================================================
// MIXXMATCH ESCRITORIO - AYUDANTE DE AUDIO DE WINDOWS (C#, .NET FRAMEWORK 4)
// Programa chico que la app de escritorio abre en segundo plano (ver audioDeWindows.js).
// Lee las salidas de audio con la API Core Audio de Windows (IMMDeviceEnumerator): cuál es la
// predeterminada y, de cada una, su ID fijo, su nombre, su tipo ("form factor": auriculares,
// parlantes, digital...), si Equalizer APO está instalado en ella (registro, solo lectura), su
// formato (frecuencia y bits), su volumen y si está silenciada (IAudioEndpointVolume).
// Escribe el estado como una línea JSON al arrancar y cada vez que Windows avisa un cambio
// (IMMNotificationClient y los avisos de volumen de cada salida).
// También atiende pedidos por la entrada estándar, uno por línea: "<número> <pedido> <datos...>".
// Contesta con una línea {"tipo":"respuesta","n":<número>,"ok":...}. Los pedidos solo aceptan
// salidas que el propio ayudante listó. Pedidos:
//   estado                          vuelve a escribir el estado
//   formatos <salida>               formatos que acepta la salida (frecuencias y bits)
//   exclusivo <salida>              si otro programa la tiene en modo exclusivo
//   volumen <salida> <0-100>        cambia el volumen
//   silenciar <salida> <0|1>        silencia o vuelve a activar el sonido
//   predeterminar <salida>          la deja como salida predeterminada (IPolicyConfig)
//   formato <salida> <hz> <bits>    cambia el formato en modo compartido (IPolicyConfig)
// IPolicyConfig es una interfaz de Windows no documentada (la que usa el panel de Sonido): al
// arrancar se comprueba que responde y, si no, esos dos pedidos se rechazan y el estado lo dice.
// Una línea que no empieza con un número pide el estado. Cuando la entrada se cierra (se cerró la
// app), termina.
// Uso: MixxMatchAudio.exe [--una-vez | --capacidades]
// Se compila con el csc de .NET Framework 4 que trae Windows (C# 5): npm run nativo
// =========================================================================

using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using Microsoft.Win32;

namespace MixxMatch
{
    // Dirección del audio y rol del dispositivo predeterminado (mmdeviceapi.h)
    enum EDataFlow { eRender = 0, eCapture = 1, eAll = 2 }
    enum ERole { eConsole = 0, eMultimedia = 1, eCommunications = 2 }

    // Clave de una propiedad del dispositivo (PROPERTYKEY)
    [StructLayout(LayoutKind.Sequential)]
    struct PropertyKey
    {
        public Guid fmtid;
        public int pid;
        public PropertyKey(string guid, int id) { fmtid = new Guid(guid); pid = id; }
    }

    // Valor de una propiedad (PROPVARIANT de 24 bytes en x64); solo se leen textos, enteros y blobs
    // (en un blob, "entero" es el largo y "relleno" el puntero a los datos)
    [StructLayout(LayoutKind.Explicit)]
    struct PropVariant
    {
        [FieldOffset(0)] public ushort vt;
        [FieldOffset(8)] public IntPtr puntero;
        [FieldOffset(8)] public uint entero;
        [FieldOffset(16)] public IntPtr relleno;
    }

    // Formato de audio (WAVEFORMATEXTENSIBLE, 40 bytes)
    [StructLayout(LayoutKind.Sequential, Pack = 2)]
    struct FormatoOnda
    {
        public ushort etiqueta;
        public ushort canales;
        public uint muestrasPorSegundo;
        public uint bytesPorSegundo;
        public ushort alineacion;
        public ushort bitsPorMuestra;
        public ushort tamanoExtra;
        public ushort bitsValidos;
        public uint mascaraCanales;
        public Guid subformato;
    }

    // Objeto COM que lista los dispositivos de audio
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    class MMDeviceEnumeratorCom { }

    // Objeto COM de la configuración de audio de Windows (no documentado; ver IPolicyConfig)
    [ComImport, Guid("870af99c-171d-4f9e-af0d-e63df40c2bc9")]
    class PolicyConfigCom { }

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceEnumerator
    {
        [PreserveSig] int EnumAudioEndpoints(EDataFlow flujo, int estados, out IMMDeviceCollection dispositivos);
        [PreserveSig] int GetDefaultAudioEndpoint(EDataFlow flujo, ERole rol, out IMMDevice dispositivo);
        [PreserveSig] int GetDevice([MarshalAs(UnmanagedType.LPWStr)] string id, out IMMDevice dispositivo);
        [PreserveSig] int RegisterEndpointNotificationCallback(IMMNotificationClient cliente);
        [PreserveSig] int UnregisterEndpointNotificationCallback(IMMNotificationClient cliente);
    }

    [ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceCollection
    {
        [PreserveSig] int GetCount(out uint cantidad);
        [PreserveSig] int Item(uint indice, out IMMDevice dispositivo);
    }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDevice
    {
        [PreserveSig] int Activate(ref Guid iid, int contexto, IntPtr parametros, [MarshalAs(UnmanagedType.IUnknown)] out object interfaz);
        [PreserveSig] int OpenPropertyStore(int acceso, out IPropertyStore propiedades);
        [PreserveSig] int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
        [PreserveSig] int GetState(out int estado);
    }

    [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPropertyStore
    {
        [PreserveSig] int GetCount(out int cantidad);
        [PreserveSig] int GetAt(int indice, out PropertyKey clave);
        [PreserveSig] int GetValue(ref PropertyKey clave, out PropVariant valor);
        [PreserveSig] int SetValue(ref PropertyKey clave, ref PropVariant valor);
        [PreserveSig] int Commit();
    }

    // Cliente de audio de una salida: formatos que acepta y si está libre (solo se prueba, nunca suena)
    [ComImport, Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioClient
    {
        [PreserveSig] int Initialize(int modo, int banderas, long duracion, long periodo, IntPtr formato, IntPtr sesion);
        [PreserveSig] int GetBufferSize(out uint tamano);
        [PreserveSig] int GetStreamLatency(out long latencia);
        [PreserveSig] int GetCurrentPadding(out uint relleno);
        [PreserveSig] int IsFormatSupported(int modo, IntPtr formato, IntPtr masParecido);
        [PreserveSig] int GetMixFormat(out IntPtr formato);
    }

    // Volumen y silencio de una salida
    [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioEndpointVolume
    {
        [PreserveSig] int RegisterControlChangeNotify(IAudioEndpointVolumeCallback aviso);
        [PreserveSig] int UnregisterControlChangeNotify(IAudioEndpointVolumeCallback aviso);
        [PreserveSig] int GetChannelCount(out uint canales);
        [PreserveSig] int SetMasterVolumeLevel(float db, ref Guid contexto);
        [PreserveSig] int SetMasterVolumeLevelScalar(float nivel, ref Guid contexto);
        [PreserveSig] int GetMasterVolumeLevel(out float db);
        [PreserveSig] int GetMasterVolumeLevelScalar(out float nivel);
        [PreserveSig] int SetChannelVolumeLevel(uint canal, float db, ref Guid contexto);
        [PreserveSig] int SetChannelVolumeLevelScalar(uint canal, float nivel, ref Guid contexto);
        [PreserveSig] int GetChannelVolumeLevel(uint canal, out float db);
        [PreserveSig] int GetChannelVolumeLevelScalar(uint canal, out float nivel);
        [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool silencio, ref Guid contexto);
        [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool silencio);
    }

    [ComImport, Guid("657804FA-D6AD-4496-8A60-352752AF4F89"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioEndpointVolumeCallback
    {
        [PreserveSig] int OnNotify(IntPtr datos);
    }

    // Configuración de audio de Windows (no documentada; es la que usa el panel de Sonido). Se
    // declaran todos los métodos en el orden de la tabla aunque solo se usen algunos.
    [ComImport, Guid("f8679f50-850a-41cf-9c72-430f290290c8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPolicyConfig
    {
        [PreserveSig] int GetMixFormat([MarshalAs(UnmanagedType.LPWStr)] string id, out IntPtr formato);
        [PreserveSig] int GetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string id, int predeterminado, out IntPtr formato);
        [PreserveSig] int ResetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string id);
        [PreserveSig] int SetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr formatoDispositivo, IntPtr formatoMezcla);
        [PreserveSig] int GetProcessingPeriod([MarshalAs(UnmanagedType.LPWStr)] string id, int predeterminado, IntPtr periodoPredeterminado, IntPtr periodoMinimo);
        [PreserveSig] int SetProcessingPeriod([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr periodo);
        [PreserveSig] int GetShareMode([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr modo);
        [PreserveSig] int SetShareMode([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr modo);
        [PreserveSig] int GetPropertyValue([MarshalAs(UnmanagedType.LPWStr)] string id, ref PropertyKey clave, IntPtr valor);
        [PreserveSig] int SetPropertyValue([MarshalAs(UnmanagedType.LPWStr)] string id, ref PropertyKey clave, IntPtr valor);
        [PreserveSig] int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, ERole rol);
    }

    // Avisos de Windows: dispositivo agregado, quitado, activado o desactivado, nueva salida predeterminada
    [ComImport, Guid("7991EEC9-7E89-4D85-8390-6C703CEC60C0"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMNotificationClient
    {
        void OnDeviceStateChanged([MarshalAs(UnmanagedType.LPWStr)] string id, int estado);
        void OnDeviceAdded([MarshalAs(UnmanagedType.LPWStr)] string id);
        void OnDeviceRemoved([MarshalAs(UnmanagedType.LPWStr)] string id);
        void OnDefaultDeviceChanged(EDataFlow flujo, ERole rol, [MarshalAs(UnmanagedType.LPWStr)] string id);
        void OnPropertyValueChanged([MarshalAs(UnmanagedType.LPWStr)] string id, PropertyKey clave);
    }

    // Recibe los avisos y pide publicar el estado (sin llamar a Core Audio desde el aviso)
    class Notificador : IMMNotificationClient
    {
        public void OnDeviceStateChanged(string id, int estado) { Programa.AvisarCambio(); }
        public void OnDeviceAdded(string id) { Programa.AvisarCambio(); }
        public void OnDeviceRemoved(string id) { Programa.AvisarCambio(); }
        public void OnDefaultDeviceChanged(EDataFlow flujo, ERole rol, string id) { Programa.AvisarCambio(); }
        public void OnPropertyValueChanged(string id, PropertyKey clave) { Programa.AvisarCambio(); }
    }

    // Recibe los avisos de volumen y silencio de las salidas
    class AvisoVolumen : IAudioEndpointVolumeCallback
    {
        public int OnNotify(IntPtr datos) { Programa.AvisarCambio(); return 0; }
    }

    // Error de un pedido, con el texto que se le muestra al usuario
    class ErrorDePedido : Exception
    {
        public ErrorDePedido(string mensaje) : base(mensaje) { }
    }

    static class Programa
    {
        const int DISPOSITIVO_ACTIVO = 1;
        const int SOLO_LECTURA = 0;
        const int CLSCTX_ALL = 23;
        const ushort VT_UI4 = 19;
        const ushort VT_LPWSTR = 31;
        const ushort VT_BLOB = 65;
        const ushort FORMATO_EXTENSIBLE = 0xFFFE;
        const int MODO_COMPARTIDO = 0;
        const int MODO_EXCLUSIVO = 1;
        // Sesión de prueba oculta en el mezclador de volumen y que se borra sola
        const int SESION_OCULTA = 0x10000000 | 0x20000000 | 0x40000000;
        const long DURACION_PRUEBA = 200000;
        static readonly int EN_USO = unchecked((int)0x8889000A);
        // Espera para juntar varios avisos seguidos (Windows avisa una vez por cada rol)
        const int ESPERA_MS = 250;

        static readonly PropertyKey NOMBRE = new PropertyKey("a45c254e-df1c-4efd-8020-67d146a850e0", 14);
        static readonly PropertyKey FACTOR_FORMA = new PropertyKey("1da5d803-d492-4edd-8c23-e0c0ffee7f0e", 0);
        static readonly PropertyKey FORMATO_DISPOSITIVO = new PropertyKey("f19f064d-082c-4e27-bc73-6882a1bb8e4c", 0);
        static readonly Guid IID_CLIENTE = new Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2");
        static readonly Guid IID_VOLUMEN = new Guid("5CDF2C82-841E-4546-9722-0CF74078229A");
        static readonly Guid PCM = new Guid("00000001-0000-0010-8000-00aa00389b71");
        static readonly Guid FLOTANTE = new Guid("00000003-0000-0010-8000-00aa00389b71");

        // Formatos que se prueban en cada salida
        static readonly uint[] FRECUENCIAS = { 44100, 48000, 88200, 96000, 176400, 192000, 352800, 384000 };
        static readonly int[] BITS = { 16, 24, 32 };

        static readonly object candado = new object();
        static IMMDeviceEnumerator enumerador;
        static IPolicyConfig politica;
        static string motivoSinCambios;
        static Timer temporizador;
        static string ultimo;
        static bool escuchando;
        // Salidas listadas en el último estado: los pedidos solo aceptan estas
        static HashSet<string> conocidas = new HashSet<string>(StringComparer.Ordinal);
        // Volumen de cada salida, con el aviso de cambios ya registrado
        static readonly Dictionary<string, IAudioEndpointVolume> volumenes = new Dictionary<string, IAudioEndpointVolume>(StringComparer.Ordinal);
        static readonly AvisoVolumen avisoVolumen = new AvisoVolumen();

        [DllImport("ole32.dll")]
        static extern int PropVariantClear(ref PropVariant valor);

        [MTAThread]
        static int Main(string[] args)
        {
            bool unaVez = Array.IndexOf(args, "--una-vez") >= 0;
            if (Array.IndexOf(args, "--capacidades") >= 0)
            {
                // Solo comprueba que la interfaz de cambios exista (sirve sin servicio de audio, en CI)
                CrearPolitica();
                Escribir("{\"tipo\":\"capacidades\",\"cambios\":" + (politica != null ? "true" : "false") + ",\"motivo\":" + Json(motivoSinCambios) + "}");
                return 0;
            }
            try
            {
                enumerador = (IMMDeviceEnumerator)new MMDeviceEnumeratorCom();
            }
            catch (Exception error)
            {
                Escribir(Error("No se pudo abrir el audio de Windows: " + error.Message));
                return 1;
            }
            PrepararCambios();

            escuchando = !unaVez;
            Publicar(true);
            if (unaVez) return 0;

            temporizador = new Timer(delegate { Publicar(false); }, null, Timeout.Infinite, Timeout.Infinite);
            Notificador notificador = new Notificador();
            int resultado = enumerador.RegisterEndpointNotificationCallback(notificador);
            if (resultado != 0) Escribir(Error("Windows no aceptó el aviso de cambios (0x" + resultado.ToString("X8") + ")."));

            // Cada línea que llega es un pedido; cuando la entrada se cierra, termina
            try
            {
                string linea;
                while ((linea = Console.In.ReadLine()) != null) Atender(linea);
            }
            catch (IOException) { }

            enumerador.UnregisterEndpointNotificationCallback(notificador);
            lock (candado)
            {
                foreach (IAudioEndpointVolume volumen in volumenes.Values)
                {
                    volumen.UnregisterControlChangeNotify(avisoVolumen);
                    Marshal.ReleaseComObject(volumen);
                }
                volumenes.Clear();
            }
            return 0;
        }

        // Windows avisó un cambio: publica el estado cuando dejen de llegar avisos
        public static void AvisarCambio()
        {
            Timer t = temporizador;
            if (t != null) t.Change(ESPERA_MS, Timeout.Infinite);
        }

        // Crea la interfaz no documentada de cambios (null si esta versión de Windows no la tiene)
        static void CrearPolitica()
        {
            try
            {
                politica = (IPolicyConfig)new PolicyConfigCom();
                motivoSinCambios = null;
            }
            catch (Exception error)
            {
                politica = null;
                motivoSinCambios = "Esta versión de Windows no tiene la función que usa el panel de Sonido para cambiar la salida y el formato (" + error.GetType().Name + ").";
            }
        }

        // Comprueba, sin cambiar nada, que la interfaz de cambios responde: lee con ella el formato
        // de mezcla de la salida predeterminada y revisa que tenga sentido
        static void PrepararCambios()
        {
            CrearPolitica();
            if (politica == null) return;
            string id = Predeterminada();
            if (id == null) return;
            IntPtr puntero;
            int resultado = politica.GetMixFormat(id, out puntero);
            FormatoOnda? formato = resultado == 0 ? LeerFormatoDeMemoria(puntero) : null;
            if (puntero != IntPtr.Zero) Marshal.FreeCoTaskMem(puntero);
            if (!formato.HasValue || formato.Value.canales < 1 || formato.Value.canales > 32 ||
                formato.Value.muestrasPorSegundo < 8000 || formato.Value.muestrasPorSegundo > 768000)
            {
                politica = null;
                motivoSinCambios = "La función de Windows para cambiar la salida y el formato no respondió como se esperaba (0x" + resultado.ToString("X8") + ").";
            }
        }

        // Escribe el estado si cambió (o siempre, si se pide)
        static void Publicar(bool siempre)
        {
            lock (candado)
            {
                string estado;
                try
                {
                    estado = Estado();
                }
                catch (Exception error)
                {
                    Escribir(Error("No se pudieron leer las salidas de audio: " + error.Message));
                    return;
                }
                if (!siempre && estado == ultimo) return;
                ultimo = estado;
                Escribir(estado);
            }
        }

        // ID de la salida predeterminada (null si no hay)
        static string Predeterminada()
        {
            IMMDevice dispositivo;
            if (enumerador.GetDefaultAudioEndpoint(EDataFlow.eRender, ERole.eConsole, out dispositivo) != 0 || dispositivo == null) return null;
            string id;
            if (dispositivo.GetId(out id) != 0) id = null;
            Marshal.ReleaseComObject(dispositivo);
            return id;
        }

        // Una línea JSON con la salida predeterminada y las salidas activas
        static string Estado()
        {
            HashSet<string> clsidApo = ClsidsDeEqualizerApo();
            string predeterminada = Predeterminada();
            HashSet<string> vistas = new HashSet<string>(StringComparer.Ordinal);

            StringBuilder json = new StringBuilder();
            json.Append("{\"tipo\":\"estado\",\"predeterminada\":").Append(Json(predeterminada));
            json.Append(",\"apoInstalado\":").Append(clsidApo == null ? "null" : clsidApo.Count > 0 ? "true" : "false");
            json.Append(",\"cambios\":").Append(politica != null ? "true" : "false");
            json.Append(",\"motivoCambios\":").Append(Json(motivoSinCambios));
            json.Append(",\"salidas\":[");

            IMMDeviceCollection coleccion;
            if (enumerador.EnumAudioEndpoints(EDataFlow.eRender, DISPOSITIVO_ACTIVO, out coleccion) == 0 && coleccion != null)
            {
                uint cantidad;
                if (coleccion.GetCount(out cantidad) != 0) cantidad = 0;
                bool primera = true;
                for (uint i = 0; i < cantidad; i++)
                {
                    IMMDevice salida;
                    if (coleccion.Item(i, out salida) != 0 || salida == null) continue;
                    string id;
                    if (salida.GetId(out id) != 0 || id == null)
                    {
                        Marshal.ReleaseComObject(salida);
                        continue;
                    }
                    string nombre = null;
                    uint? factorForma = null;
                    FormatoOnda? formato = null;
                    IPropertyStore propiedades;
                    if (salida.OpenPropertyStore(SOLO_LECTURA, out propiedades) == 0 && propiedades != null)
                    {
                        nombre = LeerTexto(propiedades, NOMBRE);
                        factorForma = LeerEntero(propiedades, FACTOR_FORMA);
                        formato = LeerFormatoGuardado(propiedades, FORMATO_DISPOSITIVO);
                        Marshal.ReleaseComObject(propiedades);
                    }
                    int? volumen = null;
                    bool? silencio = null;
                    IAudioEndpointVolume control = VolumenDe(id, salida);
                    if (control != null)
                    {
                        float nivel;
                        bool mudo;
                        if (control.GetMasterVolumeLevelScalar(out nivel) == 0) volumen = (int)Math.Round(nivel * 100);
                        if (control.GetMute(out mudo) == 0) silencio = mudo;
                    }
                    Marshal.ReleaseComObject(salida);
                    vistas.Add(id);

                    bool? apo = clsidApo == null ? (bool?)null : TieneEqualizerApo(id, clsidApo);
                    if (!primera) json.Append(',');
                    primera = false;
                    json.Append("{\"id\":").Append(Json(id));
                    json.Append(",\"nombre\":").Append(Json(nombre));
                    json.Append(",\"factorForma\":").Append(factorForma.HasValue ? factorForma.Value.ToString() : "null");
                    json.Append(",\"apo\":").Append(apo.HasValue ? (apo.Value ? "true" : "false") : "null");
                    json.Append(",\"formato\":").Append(FormatoJson(formato));
                    json.Append(",\"volumen\":").Append(volumen.HasValue ? volumen.Value.ToString() : "null");
                    json.Append(",\"silencio\":").Append(silencio.HasValue ? (silencio.Value ? "true" : "false") : "null");
                    json.Append('}');
                }
                Marshal.ReleaseComObject(coleccion);
            }
            json.Append("]}");

            // Las salidas que ya no están dejan de avisar cambios de volumen
            List<string> idas = new List<string>();
            foreach (string id in volumenes.Keys) if (!vistas.Contains(id)) idas.Add(id);
            foreach (string id in idas)
            {
                IAudioEndpointVolume volumen = volumenes[id];
                if (escuchando) volumen.UnregisterControlChangeNotify(avisoVolumen);
                Marshal.ReleaseComObject(volumen);
                volumenes.Remove(id);
            }
            conocidas = vistas;
            return json.ToString();
        }

        // Control de volumen de una salida, con el aviso de cambios registrado (null si no se pudo abrir)
        static IAudioEndpointVolume VolumenDe(string id, IMMDevice salida)
        {
            IAudioEndpointVolume volumen;
            if (volumenes.TryGetValue(id, out volumen)) return volumen;
            Guid iid = IID_VOLUMEN;
            object interfaz;
            if (salida.Activate(ref iid, CLSCTX_ALL, IntPtr.Zero, out interfaz) != 0 || interfaz == null) return null;
            volumen = (IAudioEndpointVolume)interfaz;
            if (escuchando) volumen.RegisterControlChangeNotify(avisoVolumen);
            volumenes[id] = volumen;
            return volumen;
        }

        // Atiende una línea de la entrada: "<número> <pedido> <datos...>" (cualquier otra pide el estado)
        static void Atender(string linea)
        {
            string[] partes = linea.Trim().Split(new char[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
            int numero;
            if (partes.Length < 2 || !int.TryParse(partes[0], NumberStyles.None, CultureInfo.InvariantCulture, out numero))
            {
                Publicar(true);
                return;
            }
            string respuesta;
            lock (candado)
            {
                try
                {
                    string datos = Resolver(partes[1], partes);
                    respuesta = "{\"tipo\":\"respuesta\",\"n\":" + numero + ",\"ok\":true,\"datos\":" + (datos ?? "null") + "}";
                }
                catch (ErrorDePedido error)
                {
                    respuesta = "{\"tipo\":\"respuesta\",\"n\":" + numero + ",\"ok\":false,\"error\":" + Json(error.Message) + "}";
                }
                catch (Exception error)
                {
                    respuesta = "{\"tipo\":\"respuesta\",\"n\":" + numero + ",\"ok\":false,\"error\":" + Json("Windows no pudo completar el pedido: " + error.Message) + "}";
                }
            }
            Escribir(respuesta);
        }

        // Hace lo que pide el pedido y devuelve sus datos en JSON (null si no tiene)
        static string Resolver(string pedido, string[] partes)
        {
            switch (pedido)
            {
                case "estado":
                    Publicar(true);
                    return null;
                case "formatos":
                    return "{\"formatos\":" + FormatosAceptados(SalidaPedida(partes, 3)) + "}";
                case "exclusivo":
                    {
                        bool? enUso = EnUsoExclusivo(SalidaPedida(partes, 3));
                        return "{\"exclusivo\":" + (enUso.HasValue ? (enUso.Value ? "true" : "false") : "null") + "}";
                    }
                case "volumen":
                    {
                        string id = SalidaPedida(partes, 4);
                        int valor = Numero(partes[3], 0, 100);
                        Guid contexto = Guid.Empty;
                        Comprobar(ControlDeVolumen(id).SetMasterVolumeLevelScalar(valor / 100f, ref contexto), "No se pudo cambiar el volumen");
                        return null;
                    }
                case "silenciar":
                    {
                        string id = SalidaPedida(partes, 4);
                        int valor = Numero(partes[3], 0, 1);
                        Guid contexto = Guid.Empty;
                        Comprobar(ControlDeVolumen(id).SetMute(valor == 1, ref contexto), "No se pudo silenciar la salida");
                        return null;
                    }
                case "predeterminar":
                    {
                        string id = SalidaPedida(partes, 3);
                        Comprobar(Politica().SetDefaultEndpoint(id, ERole.eConsole), "Windows no dejó cambiar la salida predeterminada");
                        Comprobar(Politica().SetDefaultEndpoint(id, ERole.eMultimedia), "Windows no dejó cambiar la salida predeterminada");
                        return null;
                    }
                case "formato":
                    {
                        string id = SalidaPedida(partes, 5);
                        uint hz = (uint)Numero(partes[3], 8000, 768000);
                        int bits = Numero(partes[4], 16, 32);
                        if (Array.IndexOf(FRECUENCIAS, hz) < 0 || Array.IndexOf(BITS, bits) < 0) throw new ErrorDePedido("Ese formato no está entre los que MixxMatch puede elegir.");
                        CambiarFormato(id, hz, bits);
                        return null;
                    }
                default:
                    throw new ErrorDePedido("Pedido desconocido.");
            }
        }

        // La salida del pedido (tercer dato), que tiene que estar en la última lista; también revisa
        // que el pedido traiga la cantidad de datos esperada
        static string SalidaPedida(string[] partes, int cantidad)
        {
            if (partes.Length != cantidad) throw new ErrorDePedido("El pedido no tiene los datos esperados.");
            if (!conocidas.Contains(partes[2])) throw new ErrorDePedido("Esa salida de audio ya no está conectada.");
            return partes[2];
        }

        // Número entero dentro de un rango
        static int Numero(string texto, int minimo, int maximo)
        {
            int valor;
            if (!int.TryParse(texto, NumberStyles.None, CultureInfo.InvariantCulture, out valor) || valor < minimo || valor > maximo)
            {
                throw new ErrorDePedido("El pedido trae un número fuera de rango.");
            }
            return valor;
        }

        // Falla con un mensaje claro si Windows devolvió un error (S_FALSE, "ya estaba así", es un éxito)
        static void Comprobar(int resultado, string mensaje)
        {
            if (resultado < 0) throw new ErrorDePedido(mensaje + " (0x" + resultado.ToString("X8") + ").");
        }

        // La interfaz de cambios, o un error si no está disponible
        static IPolicyConfig Politica()
        {
            if (politica == null) throw new ErrorDePedido(motivoSinCambios ?? "Windows no deja cambiar la salida ni el formato desde MixxMatch.");
            return politica;
        }

        // Control de volumen de una salida conocida
        static IAudioEndpointVolume ControlDeVolumen(string id)
        {
            IAudioEndpointVolume volumen;
            if (volumenes.TryGetValue(id, out volumen)) return volumen;
            throw new ErrorDePedido("No se pudo abrir el control de volumen de esa salida.");
        }

        // Abre una salida por su ID (el que lo pide la libera)
        static IMMDevice Dispositivo(string id)
        {
            IMMDevice dispositivo;
            if (enumerador.GetDevice(id, out dispositivo) != 0 || dispositivo == null) throw new ErrorDePedido("Esa salida de audio ya no está conectada.");
            return dispositivo;
        }

        // Cliente de audio de una salida (para probar formatos; nunca se pone a sonar)
        static IAudioClient Cliente(IMMDevice dispositivo)
        {
            Guid iid = IID_CLIENTE;
            object interfaz;
            Comprobar(dispositivo.Activate(ref iid, CLSCTX_ALL, IntPtr.Zero, out interfaz), "No se pudo abrir la salida");
            return (IAudioClient)interfaz;
        }

        // true si otro programa tiene la salida en modo exclusivo: se intenta preparar (sin arrancar)
        // una reproducción compartida, que Windows rechaza en ese caso. null si no se puede saber.
        static bool? EnUsoExclusivo(string id)
        {
            IMMDevice dispositivo = Dispositivo(id);
            IAudioClient cliente = null;
            IntPtr mezcla = IntPtr.Zero;
            try
            {
                cliente = Cliente(dispositivo);
                if (cliente.GetMixFormat(out mezcla) != 0) return null;
                int resultado = cliente.Initialize(MODO_COMPARTIDO, SESION_OCULTA, DURACION_PRUEBA, 0, mezcla, IntPtr.Zero);
                if (resultado == EN_USO) return true;
                return resultado == 0 ? (bool?)false : null;
            }
            finally
            {
                if (mezcla != IntPtr.Zero) Marshal.FreeCoTaskMem(mezcla);
                if (cliente != null) Marshal.ReleaseComObject(cliente);
                Marshal.ReleaseComObject(dispositivo);
            }
        }

        // Formatos que acepta la salida, como los lista el panel de Sonido: cada frecuencia y bits que
        // el controlador acepta en modo exclusivo, con los canales de su formato actual
        static string FormatosAceptados(string id)
        {
            IMMDevice dispositivo = Dispositivo(id);
            IAudioClient cliente = null;
            try
            {
                cliente = Cliente(dispositivo);
                FormatoOnda actual = FormatoActual(dispositivo, cliente);
                StringBuilder json = new StringBuilder("[");
                bool primero = true;
                foreach (uint hz in FRECUENCIAS)
                {
                    foreach (int bits in BITS)
                    {
                        if (Contenedor(cliente, actual, hz, bits) == 0) continue;
                        if (!primero) json.Append(',');
                        primero = false;
                        json.Append("{\"hz\":").Append(hz).Append(",\"bits\":").Append(bits).Append('}');
                    }
                }
                return json.Append(']').ToString();
            }
            finally
            {
                if (cliente != null) Marshal.ReleaseComObject(cliente);
                Marshal.ReleaseComObject(dispositivo);
            }
        }

        // Formato actual de la salida (el guardado; si no, el de mezcla) para copiar sus canales
        static FormatoOnda FormatoActual(IMMDevice dispositivo, IAudioClient cliente)
        {
            IPropertyStore propiedades;
            FormatoOnda? guardado = null;
            if (dispositivo.OpenPropertyStore(SOLO_LECTURA, out propiedades) == 0 && propiedades != null)
            {
                guardado = LeerFormatoGuardado(propiedades, FORMATO_DISPOSITIVO);
                Marshal.ReleaseComObject(propiedades);
            }
            if (guardado.HasValue) return guardado.Value;
            IntPtr mezcla;
            Comprobar(cliente.GetMixFormat(out mezcla), "No se pudo leer el formato de la salida");
            try
            {
                FormatoOnda? deMezcla = LeerFormatoDeMemoria(mezcla);
                if (!deMezcla.HasValue) throw new ErrorDePedido("No se pudo leer el formato de la salida.");
                return deMezcla.Value;
            }
            finally
            {
                Marshal.FreeCoTaskMem(mezcla);
            }
        }

        // Tamaño de muestra con el que la salida acepta esa frecuencia y esos bits (0 si no la acepta).
        // 24 bits se prueba primero en 3 bytes por muestra y después en 4, como hacen los controladores.
        static int Contenedor(IAudioClient cliente, FormatoOnda actual, uint hz, int bits)
        {
            int[] opciones = bits == 24 ? new int[] { 24, 32 } : new int[] { bits };
            foreach (int contenedor in opciones)
            {
                if (Acepta(cliente, ArmarFormato(actual, hz, bits, contenedor))) return contenedor;
            }
            return 0;
        }

        // ¿El controlador acepta ese formato en modo exclusivo?
        static bool Acepta(IAudioClient cliente, FormatoOnda formato)
        {
            IntPtr puntero = Marshal.AllocCoTaskMem(Marshal.SizeOf(typeof(FormatoOnda)));
            try
            {
                Marshal.StructureToPtr(formato, puntero, false);
                return cliente.IsFormatSupported(MODO_EXCLUSIVO, puntero, IntPtr.Zero) == 0;
            }
            finally
            {
                Marshal.FreeCoTaskMem(puntero);
            }
        }

        // Formato PCM entero con la frecuencia, los bits y el tamaño de muestra pedidos, y los canales
        // del formato actual
        static FormatoOnda ArmarFormato(FormatoOnda actual, uint hz, int bits, int contenedor)
        {
            FormatoOnda formato = new FormatoOnda();
            formato.etiqueta = FORMATO_EXTENSIBLE;
            formato.canales = actual.canales;
            formato.muestrasPorSegundo = hz;
            formato.bitsPorMuestra = (ushort)contenedor;
            formato.alineacion = (ushort)(actual.canales * contenedor / 8);
            formato.bytesPorSegundo = hz * formato.alineacion;
            formato.tamanoExtra = 22;
            formato.bitsValidos = (ushort)bits;
            formato.mascaraCanales = actual.etiqueta == FORMATO_EXTENSIBLE && actual.mascaraCanales != 0
                ? actual.mascaraCanales
                : (actual.canales == 1 ? 4u : actual.canales == 2 ? 3u : 0u);
            formato.subformato = PCM;
            return formato;
        }

        // Cambia el formato de la salida en modo compartido: el de la salida (frecuencia y bits) y el de
        // mezcla de Windows (misma frecuencia, en coma flotante), como el panel de Sonido
        static void CambiarFormato(string id, uint hz, int bits)
        {
            IPolicyConfig cambios = Politica();
            IMMDevice dispositivo = Dispositivo(id);
            IAudioClient cliente = null;
            IntPtr mezclaActual = IntPtr.Zero;
            IntPtr nuevoDispositivo = IntPtr.Zero;
            IntPtr nuevaMezcla = IntPtr.Zero;
            try
            {
                cliente = Cliente(dispositivo);
                FormatoOnda actual = FormatoActual(dispositivo, cliente);
                int contenedor = Contenedor(cliente, actual, hz, bits);
                if (contenedor == 0) throw new ErrorDePedido("Esa salida no acepta ese formato.");

                Comprobar(cambios.GetMixFormat(id, out mezclaActual), "No se pudo leer el formato de mezcla");
                FormatoOnda? mezcla = LeerFormatoDeMemoria(mezclaActual);
                if (!mezcla.HasValue) throw new ErrorDePedido("No se pudo leer el formato de mezcla.");
                FormatoOnda mezclaNueva = mezcla.Value;
                mezclaNueva.muestrasPorSegundo = hz;
                mezclaNueva.bytesPorSegundo = hz * mezclaNueva.alineacion;

                int tamano = Marshal.SizeOf(typeof(FormatoOnda));
                nuevoDispositivo = Marshal.AllocCoTaskMem(tamano);
                nuevaMezcla = Marshal.AllocCoTaskMem(tamano);
                Marshal.StructureToPtr(ArmarFormato(actual, hz, bits, contenedor), nuevoDispositivo, false);
                Marshal.StructureToPtr(mezclaNueva, nuevaMezcla, false);
                Comprobar(cambios.SetDeviceFormat(id, nuevoDispositivo, nuevaMezcla), "Windows no aceptó el formato");
            }
            finally
            {
                if (mezclaActual != IntPtr.Zero) Marshal.FreeCoTaskMem(mezclaActual);
                if (nuevoDispositivo != IntPtr.Zero) Marshal.FreeCoTaskMem(nuevoDispositivo);
                if (nuevaMezcla != IntPtr.Zero) Marshal.FreeCoTaskMem(nuevaMezcla);
                if (cliente != null) Marshal.ReleaseComObject(cliente);
                Marshal.ReleaseComObject(dispositivo);
            }
        }

        // Formato guardado en una propiedad (blob con un WAVEFORMATEX); null si no está
        static FormatoOnda? LeerFormatoGuardado(IPropertyStore propiedades, PropertyKey clave)
        {
            PropVariant valor;
            if (propiedades.GetValue(ref clave, out valor) != 0) return null;
            try
            {
                return valor.vt == VT_BLOB ? LeerFormato(valor.relleno, (int)valor.entero) : null;
            }
            finally
            {
                PropVariantClear(ref valor);
            }
        }

        // Formato que Windows dejó en memoria (su largo sale del propio formato)
        static FormatoOnda? LeerFormatoDeMemoria(IntPtr puntero)
        {
            if (puntero == IntPtr.Zero) return null;
            return LeerFormato(puntero, 18 + (ushort)Marshal.ReadInt16(puntero, 16));
        }

        // WAVEFORMATEX o WAVEFORMATEXTENSIBLE en memoria (null si no tiene la forma esperada)
        static FormatoOnda? LeerFormato(IntPtr puntero, int largo)
        {
            if (puntero == IntPtr.Zero || largo < 18) return null;
            FormatoOnda formato = new FormatoOnda();
            formato.etiqueta = (ushort)Marshal.ReadInt16(puntero, 0);
            formato.canales = (ushort)Marshal.ReadInt16(puntero, 2);
            formato.muestrasPorSegundo = (uint)Marshal.ReadInt32(puntero, 4);
            formato.bytesPorSegundo = (uint)Marshal.ReadInt32(puntero, 8);
            formato.alineacion = (ushort)Marshal.ReadInt16(puntero, 12);
            formato.bitsPorMuestra = (ushort)Marshal.ReadInt16(puntero, 14);
            formato.tamanoExtra = (ushort)Marshal.ReadInt16(puntero, 16);
            if (formato.etiqueta == FORMATO_EXTENSIBLE)
            {
                if (formato.tamanoExtra < 22 || largo < 40) return null;
                formato.bitsValidos = (ushort)Marshal.ReadInt16(puntero, 18);
                formato.mascaraCanales = (uint)Marshal.ReadInt32(puntero, 20);
                byte[] guid = new byte[16];
                Marshal.Copy(new IntPtr(puntero.ToInt64() + 24), guid, 0, 16);
                formato.subformato = new Guid(guid);
            }
            return formato;
        }

        // Formato en JSON: frecuencia, bits útiles y canales (null si no se sabe)
        static string FormatoJson(FormatoOnda? formato)
        {
            if (!formato.HasValue) return "null";
            FormatoOnda f = formato.Value;
            int bits = f.etiqueta == FORMATO_EXTENSIBLE && f.bitsValidos > 0 ? f.bitsValidos : f.bitsPorMuestra;
            return "{\"hz\":" + f.muestrasPorSegundo + ",\"bits\":" + bits + ",\"canales\":" + f.canales +
                ",\"flotante\":" + (f.etiqueta == 3 || (f.etiqueta == FORMATO_EXTENSIBLE && f.subformato == FLOTANTE) ? "true" : "false") + "}";
        }

        // Texto de una propiedad (null si no es texto o no está)
        static string LeerTexto(IPropertyStore propiedades, PropertyKey clave)
        {
            PropVariant valor;
            if (propiedades.GetValue(ref clave, out valor) != 0) return null;
            try
            {
                return valor.vt == VT_LPWSTR && valor.puntero != IntPtr.Zero ? Marshal.PtrToStringUni(valor.puntero) : null;
            }
            finally
            {
                PropVariantClear(ref valor);
            }
        }

        // Entero de una propiedad (null si no es un entero o no está)
        static uint? LeerEntero(IPropertyStore propiedades, PropertyKey clave)
        {
            PropVariant valor;
            if (propiedades.GetValue(ref clave, out valor) != 0) return null;
            try
            {
                return valor.vt == VT_UI4 ? (uint?)valor.entero : null;
            }
            finally
            {
                PropVariantClear(ref valor);
            }
        }

        // CLSID con los que Equalizer APO se registra como efecto de audio (vacío si no está
        // instalado; null si no se pudo leer el registro)
        static HashSet<string> ClsidsDeEqualizerApo()
        {
            HashSet<string> clsids = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            try
            {
                using (RegistryKey efectos = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Classes\AudioEngine\AudioProcessingObjects"))
                {
                    if (efectos == null) return clsids;
                    foreach (string clsid in efectos.GetSubKeyNames())
                    {
                        string nombre = null;
                        using (RegistryKey efecto = efectos.OpenSubKey(clsid))
                        {
                            if (efecto != null) nombre = efecto.GetValue("FriendlyName") as string;
                        }
                        if (nombre == null)
                        {
                            using (RegistryKey clase = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Classes\CLSID\" + clsid))
                            {
                                if (clase != null) nombre = clase.GetValue("") as string;
                            }
                        }
                        if (nombre != null && nombre.Replace(" ", "").IndexOf("EqualizerAPO", StringComparison.OrdinalIgnoreCase) >= 0) clsids.Add(clsid);
                    }
                }
                return clsids;
            }
            catch (Exception)
            {
                return null;
            }
        }

        // true si la salida tiene Equalizer APO entre sus efectos (FxProperties de su clave en el registro)
        static bool? TieneEqualizerApo(string id, HashSet<string> clsids)
        {
            if (clsids.Count == 0) return false;
            // El ID es "{0.0.0.00000000}.{guid}"; la clave del registro es "{guid}"
            int separador = id.LastIndexOf("}.{", StringComparison.Ordinal);
            string guid = separador >= 0 ? id.Substring(separador + 2) : id;
            try
            {
                using (RegistryKey efectos = Registry.LocalMachine.OpenSubKey(
                    @"SOFTWARE\Microsoft\Windows\CurrentVersion\MMDevices\Audio\Render\" + guid + @"\FxProperties"))
                {
                    if (efectos == null) return false;
                    foreach (string nombreValor in efectos.GetValueNames())
                    {
                        object valor = efectos.GetValue(nombreValor);
                        string[] textos = valor as string[];
                        if (textos == null) textos = valor is string ? new string[] { (string)valor } : new string[0];
                        foreach (string texto in textos)
                        {
                            foreach (string clsid in clsids)
                            {
                                if (texto != null && texto.IndexOf(clsid, StringComparison.OrdinalIgnoreCase) >= 0) return true;
                            }
                        }
                    }
                }
                return false;
            }
            catch (Exception)
            {
                return null;
            }
        }

        // Línea de error
        static string Error(string mensaje)
        {
            return "{\"tipo\":\"error\",\"mensaje\":" + Json(mensaje) + "}";
        }

        // Texto JSON solo con caracteres ASCII (el resto va como \uXXXX)
        static string Json(string texto)
        {
            if (texto == null) return "null";
            StringBuilder json = new StringBuilder("\"");
            foreach (char c in texto)
            {
                if (c == '"' || c == '\\') json.Append('\\').Append(c);
                else if (c < 0x20 || c > 0x7e) json.Append("\\u").Append(((int)c).ToString("x4"));
                else json.Append(c);
            }
            return json.Append('"').ToString();
        }

        // Escribe una línea en la salida estándar
        static void Escribir(string linea)
        {
            lock (candado)
            {
                Console.Out.WriteLine(linea);
                Console.Out.Flush();
            }
        }
    }
}
