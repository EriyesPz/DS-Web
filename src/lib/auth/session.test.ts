import { beforeEach, describe, expect, it, vi } from "vitest";

// --- Simulaciones (mocks) de las dependencias externas ---------------------------------

// redirect() de Next.js lanza una excepción para cortar la ejecución; se imita ese comportamiento.
vi.mock("next/navigation", () => ({
  redirect: vi.fn((destino: string) => {
    throw new Error(`REDIRECCION:${destino}`);
  }),
}));

type DatosClienteFalso = {
  usuario: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null;
  perfil?: Record<string, unknown> | null;
  errorPerfil?: { message: string } | null;
  perfilCreado?: Record<string, unknown> | null;
  errorCreacion?: { message: string } | null;
};

let datosActuales: DatosClienteFalso;
const insertarPerfil = vi.fn();

function crearClienteFalso(datos: DatosClienteFalso) {
  return {
    auth: {
      getUser: async () => ({ data: { user: datos.usuario } }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: datos.perfil ?? null,
            error: datos.errorPerfil ?? null,
          }),
        }),
      }),
      insert: (valores: unknown) => {
        insertarPerfil(valores);
        return {
          select: () => ({
            single: async () => ({
              data: datos.perfilCreado ?? null,
              error: datos.errorCreacion ?? null,
            }),
          }),
        };
      },
    }),
  };
}

vi.mock("@/lib/supabase-server", () => ({
  createSupabaseServerClient: async () => crearClienteFalso(datosActuales),
}));

import {
  assertPermission,
  getAuthContext,
  requirePermission,
  requireAuthContext,
} from "./session";
import { PERMISSIONS } from "./permissions";

const usuarioBase = { id: "usuario-1", email: "ana@correo.com" };

function perfilConRol(nombreRol: string, extra: Record<string, unknown> = {}) {
  return {
    id: "usuario-1",
    nombre_completo: "Ana Pérez",
    activo: true,
    roles: { nombre: nombreRol, es_superadmin: false },
    ...extra,
  };
}

beforeEach(() => {
  insertarPerfil.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("getAuthContext", () => {
  it("devuelve null cuando no hay un usuario autenticado", async () => {
    datosActuales = { usuario: null };
    expect(await getAuthContext()).toBeNull();
  });

  it("devuelve null cuando falla la consulta del perfil", async () => {
    datosActuales = { usuario: usuarioBase, errorPerfil: { message: "fallo de base de datos" } };
    expect(await getAuthContext()).toBeNull();
  });

  it("devuelve null cuando la cuenta está desactivada", async () => {
    datosActuales = { usuario: usuarioBase, perfil: perfilConRol("Administrador", { activo: false }) };
    expect(await getAuthContext()).toBeNull();
  });

  it("resuelve el rol de aplicación a partir del rol dinámico del perfil", async () => {
    datosActuales = { usuario: usuarioBase, perfil: perfilConRol("Administrador") };
    const contexto = await getAuthContext();
    expect(contexto?.role).toBe("admin");
    expect(contexto?.profile.rol).toBe("admin");
  });

  it("asigna el rol de menor privilegio cuando el perfil no tiene rol", async () => {
    datosActuales = { usuario: usuarioBase, perfil: { id: "usuario-1", activo: true } };
    expect((await getAuthContext())?.role).toBe("voluntario");
  });

  it("crea el perfil automáticamente cuando el usuario autenticado aún no tiene uno", async () => {
    datosActuales = {
      usuario: { ...usuarioBase, user_metadata: { full_name: "Ana Pérez" } },
      perfil: null,
      perfilCreado: { id: "usuario-1", nombre_completo: "Ana Pérez", activo: true },
    };
    const contexto = await getAuthContext();
    expect(insertarPerfil).toHaveBeenCalledTimes(1);
    expect(contexto?.role).toBe("voluntario");
  });

  it("devuelve null cuando no se puede crear el perfil automático", async () => {
    datosActuales = {
      usuario: usuarioBase,
      perfil: null,
      errorCreacion: { message: "violación de política RLS" },
    };
    expect(await getAuthContext()).toBeNull();
  });
});

describe("assertPermission", () => {
  it("lanza un error en español cuando no hay sesión iniciada", async () => {
    datosActuales = { usuario: null };
    await expect(assertPermission(PERMISSIONS.VENTAS_CREATE)).rejects.toThrow(
      "Debes iniciar sesión para realizar esta acción."
    );
  });

  it("lanza un error en español cuando el rol no tiene el permiso", async () => {
    datosActuales = { usuario: usuarioBase, perfil: { id: "usuario-1", activo: true } };
    await expect(assertPermission(PERMISSIONS.VENTAS_CREATE)).rejects.toThrow(
      "No tienes permiso para realizar esta acción."
    );
  });

  it("no lanza error cuando el rol sí tiene el permiso", async () => {
    datosActuales = { usuario: usuarioBase, perfil: perfilConRol("Administrador") };
    await expect(assertPermission(PERMISSIONS.VENTAS_CREATE)).resolves.toBeUndefined();
  });

  it("una cuenta desactivada pierde todos sus permisos aunque su rol sea administrador", async () => {
    datosActuales = { usuario: usuarioBase, perfil: perfilConRol("Administrador", { activo: false }) };
    await expect(assertPermission(PERMISSIONS.USUARIOS_UPDATE)).rejects.toThrow(
      "Debes iniciar sesión para realizar esta acción."
    );
  });
});

describe("requireAuthContext / requirePermission", () => {
  it("redirige a /auth/sin-acceso cuando no hay sesión", async () => {
    datosActuales = { usuario: null };
    await expect(requireAuthContext()).rejects.toThrow("REDIRECCION:/auth/sin-acceso");
  });

  it("redirige a /administracion/no-autorizado cuando falta el permiso", async () => {
    datosActuales = { usuario: usuarioBase, perfil: { id: "usuario-1", activo: true } };
    await expect(requirePermission(PERMISSIONS.USUARIOS_READ)).rejects.toThrow(
      "REDIRECCION:/administracion/no-autorizado"
    );
  });

  it("devuelve el contexto cuando el usuario tiene el permiso", async () => {
    datosActuales = { usuario: usuarioBase, perfil: perfilConRol("Administrador") };
    const contexto = await requirePermission(PERMISSIONS.USUARIOS_READ);
    expect(contexto.role).toBe("admin");
  });
});
