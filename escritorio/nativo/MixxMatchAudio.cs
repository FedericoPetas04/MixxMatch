// =========================================================================
// MIXXMATCH ESCRITORIO - AYUDANTE DE AUDIO DE WINDOWS (C#, .NET FRAMEWORK 4)
// Programa chico que la app de escritorio abre en segundo plano (ver audioDeWindows.js).
// Lee las salidas de audio con la API Core Audio de Windows (IMMDeviceEnumerator): cuál es la
// predeterminada y, de cada una, su ID fijo, su nombre, su tipo ("form factor": auriculares,
// parlantes, digital...) y si Equalizer APO está instalado en ella (registro, solo lectura).
// Escribe el estado como una línea JSON al arrancar y cada vez que Windows avisa un cambio
// (IMMNotificationClient). Cualquier línea que reciba por la entrada estándar pide el estado
// de nuevo; cuando la entrada se cierra (se cerró la app), termina.
// Uso: MixxMatchAudio.exe [--una-vez]
// Se compila con el csc de .NET Framework 4 que trae Windows (C# 5): npm run nativo
// =========================================================================

using System;
using System.Collections.Generic;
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

    // Valor de una propiedad (PROPVARIANT de 24 bytes en x64); solo se leen textos y enteros
    [StructLayout(LayoutKind.Explicit)]
    struct PropVariant
    {
        [FieldOffset(0)] public ushort vt;
        [FieldOffset(8)] public IntPtr puntero;
        [FieldOffset(8)] public uint entero;
        [FieldOffset(16)] public IntPtr relleno;
    }

    // Objeto COM que lista los dispositivos de audio
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    class MMDeviceEnumeratorCom { }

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

    static class Programa
    {
        const int DISPOSITIVO_ACTIVO = 1;
        const int SOLO_LECTURA = 0;
        const ushort VT_UI4 = 19;
        const ushort VT_LPWSTR = 31;
        // Espera para juntar varios avisos seguidos (Windows avisa una vez por cada rol)
        const int ESPERA_MS = 250;

        static readonly PropertyKey NOMBRE = new PropertyKey("a45c254e-df1c-4efd-8020-67d146a850e0", 14);
        static readonly PropertyKey FACTOR_FORMA = new PropertyKey("1da5d803-d492-4edd-8c23-e0c0ffee7f0e", 0);

        static readonly object candado = new object();
        static IMMDeviceEnumerator enumerador;
        static Timer temporizador;
        static string ultimo;

        [DllImport("ole32.dll")]
        static extern int PropVariantClear(ref PropVariant valor);

        [MTAThread]
        static int Main(string[] args)
        {
            bool unaVez = Array.IndexOf(args, "--una-vez") >= 0;
            try
            {
                enumerador = (IMMDeviceEnumerator)new MMDeviceEnumeratorCom();
            }
            catch (Exception error)
            {
                Escribir(Error("No se pudo abrir el audio de Windows: " + error.Message));
                return 1;
            }

            Publicar(true);
            if (unaVez) return 0;

            temporizador = new Timer(delegate { Publicar(false); }, null, Timeout.Infinite, Timeout.Infinite);
            Notificador notificador = new Notificador();
            int resultado = enumerador.RegisterEndpointNotificationCallback(notificador);
            if (resultado != 0) Escribir(Error("Windows no aceptó el aviso de cambios (0x" + resultado.ToString("X8") + ")."));

            // Cada línea que llega pide el estado; cuando la entrada se cierra, termina
            try
            {
                while (Console.In.ReadLine() != null) Publicar(true);
            }
            catch (IOException) { }

            enumerador.UnregisterEndpointNotificationCallback(notificador);
            return 0;
        }

        // Windows avisó un cambio: publica el estado cuando dejen de llegar avisos
        public static void AvisarCambio()
        {
            Timer t = temporizador;
            if (t != null) t.Change(ESPERA_MS, Timeout.Infinite);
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

        // Una línea JSON con la salida predeterminada y las salidas activas
        static string Estado()
        {
            HashSet<string> clsidApo = ClsidsDeEqualizerApo();
            string predeterminada = null;
            IMMDevice dispositivo;
            if (enumerador.GetDefaultAudioEndpoint(EDataFlow.eRender, ERole.eConsole, out dispositivo) == 0 && dispositivo != null)
            {
                string id;
                if (dispositivo.GetId(out id) == 0) predeterminada = id;
                Marshal.ReleaseComObject(dispositivo);
            }

            StringBuilder json = new StringBuilder();
            json.Append("{\"tipo\":\"estado\",\"predeterminada\":").Append(Json(predeterminada));
            json.Append(",\"apoInstalado\":").Append(clsidApo == null ? "null" : clsidApo.Count > 0 ? "true" : "false");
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
                    IPropertyStore propiedades;
                    if (salida.OpenPropertyStore(SOLO_LECTURA, out propiedades) == 0 && propiedades != null)
                    {
                        nombre = LeerTexto(propiedades, NOMBRE);
                        factorForma = LeerEntero(propiedades, FACTOR_FORMA);
                        Marshal.ReleaseComObject(propiedades);
                    }
                    Marshal.ReleaseComObject(salida);

                    bool? apo = clsidApo == null ? (bool?)null : TieneEqualizerApo(id, clsidApo);
                    if (!primera) json.Append(',');
                    primera = false;
                    json.Append("{\"id\":").Append(Json(id));
                    json.Append(",\"nombre\":").Append(Json(nombre));
                    json.Append(",\"factorForma\":").Append(factorForma.HasValue ? factorForma.Value.ToString() : "null");
                    json.Append(",\"apo\":").Append(apo.HasValue ? (apo.Value ? "true" : "false") : "null");
                    json.Append('}');
                }
                Marshal.ReleaseComObject(coleccion);
            }
            json.Append("]}");
            return json.ToString();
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
