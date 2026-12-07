import { describe, expect, it } from "vitest";
import { APP_ROLES, type AppRole } from "./roles";
import {
  PERMISSIONS,
  canAccessRoute,
  evaluarEspecialidad,
  getPermissionsForRole,
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
} from "./permissions";

const rolesNoAdministradores: AppRole[] = APP_ROLES.filter((rol) => rol !== "admin");

describe("matriz de permisos por rol", () => {
  it("el administrador posee todos los permisos del catálogo", () => {
    const permisosCatalogo = Object.values(PERMISSIONS);
    expect(getPermissionsForRole("admin")).toEqual(expect.arrayContaining(permisosCatalogo));
  });

  it("el voluntario solo puede leer y actualizar su perfil", () => {
    expect([...getPermissionsForRole("voluntario")].sort()).toEqual(
      [PERMISSIONS.PERFIL_READ, PERMISSIONS.PERFIL_UPDATE].sort()
    );
  });

  it("ningún rol distinto de administrador tiene permisos sobre brigadas ni usuarios", () => {
    const permisosRestringidos = Object.values(PERMISSIONS).filter(
      (permiso) => permiso.startsWith("brigadas.") || permiso.startsWith("usuarios.")
    );
    for (const rol of rolesNoAdministradores) {
      for (const permiso of permisosRestringidos) {
        expect(hasPermission(rol, permiso), `${rol} no debería tener ${permiso}`).toBe(false);
      }
    }
  });

  it("todo rol puede leer su propio perfil", () => {
    for (const rol of APP_ROLES) {
      expect(hasPermission(rol, PERMISSIONS.PERFIL_READ)).toBe(true);
    }
  });
});

describe("hasPermission / hasAnyPermission / hasAllPermissions", () => {
  it("deniega siempre cuando no hay rol", () => {
    expect(hasPermission(null, PERMISSIONS.PERFIL_READ)).toBe(false);
    expect(hasPermission(undefined, PERMISSIONS.PERFIL_READ)).toBe(false);
    expect(hasAnyPermission(null, [PERMISSIONS.PERFIL_READ])).toBe(false);
    expect(hasAllPermissions(undefined, [PERMISSIONS.PERFIL_READ])).toBe(false);
  });

  it("hasAnyPermission acepta si el rol tiene al menos uno de los permisos", () => {
    expect(
      hasAnyPermission("voluntario", [PERMISSIONS.USUARIOS_READ, PERMISSIONS.PERFIL_READ])
    ).toBe(true);
    expect(hasAnyPermission("voluntario", [PERMISSIONS.USUARIOS_READ])).toBe(false);
  });

  it("hasAllPermissions exige todos los permisos", () => {
    expect(
      hasAllPermissions("voluntario", [PERMISSIONS.PERFIL_READ, PERMISSIONS.PERFIL_UPDATE])
    ).toBe(true);
    expect(
      hasAllPermissions("voluntario", [PERMISSIONS.PERFIL_READ, PERMISSIONS.USUARIOS_READ])
    ).toBe(false);
  });
});

describe("canAccessRoute", () => {
  it("el administrador accede a brigadas, reportes y usuarios", () => {
    expect(canAccessRoute("admin", "/administracion/brigadas")).toBe(true);
    expect(canAccessRoute("admin", "/administracion/reportes")).toBe(true);
    expect(canAccessRoute("admin", "/administracion/usuarios")).toBe(true);
  });

  it("brigadas y reportes quedan bloqueados para cualquier rol no administrador", () => {
    for (const rol of rolesNoAdministradores) {
      expect(canAccessRoute(rol, "/administracion/brigadas"), `${rol} en brigadas`).toBe(false);
      expect(canAccessRoute(rol, "/administracion/reportes"), `${rol} en reportes`).toBe(false);
    }
  });

  it("el voluntario no accede a módulos operativos ni de usuarios", () => {
    expect(canAccessRoute("voluntario", "/administracion/usuarios")).toBe(false);
    expect(canAccessRoute("voluntario", "/administracion/inventario")).toBe(false);
    expect(canAccessRoute("voluntario", "/administracion/pacientes")).toBe(false);
  });

  it("cada rol accede únicamente a los módulos que le corresponden", () => {
    expect(canAccessRoute("encargado_bodega", "/administracion/inventario")).toBe(true);
    expect(canAccessRoute("encargado_bodega", "/administracion/pacientes")).toBe(false);
    expect(canAccessRoute("encargado_farmacia", "/administracion/farmacia")).toBe(true);
    expect(canAccessRoute("atencion_pacientes", "/administracion/pacientes")).toBe(true);
    expect(canAccessRoute("coordinador", "/administracion/voluntarios")).toBe(true);
    expect(canAccessRoute("coordinador", "/administracion/usuarios")).toBe(false);
  });

  it("el dashboard solo se evalúa en la ruta exacta, no como prefijo de las demás", () => {
    expect(canAccessRoute("voluntario", "/administracion")).toBe(true);
    expect(canAccessRoute("voluntario", "/administracion/usuarios")).toBe(false);
  });

  // Seguridad: una sesión sin rol NO debe poder entrar a ninguna ruta protegida.
  it("deniega el acceso a /administracion/perfil cuando no hay rol", () => {
    expect(canAccessRoute(null, "/administracion/perfil")).toBe(false);
    expect(canAccessRoute(undefined, "/administracion")).toBe(false);
  });

  // Coherencia: si la matriz le otorga REPORTES_READ a un rol, la ruta debería permitírselo.
  it("permite la ruta de reportes a los roles que tienen permiso de reportes en la matriz", () => {
    const rolesConPermisoReportes = APP_ROLES.filter((rol) =>
      hasAnyPermission(rol, [PERMISSIONS.REPORTES_READ, PERMISSIONS.REPORTES_PROCESS])
    );
    for (const rol of rolesConPermisoReportes) {
      expect(canAccessRoute(rol, "/administracion/reportes"), `${rol} en reportes`).toBe(true);
    }
  });
});

describe("evaluarEspecialidad", () => {
  it("no aplica filtro de especialidad a los roles distintos de voluntario", () => {
    expect(evaluarEspecialidad("coordinador", null, "/administracion/pacientes")).toBe(true);
    expect(evaluarEspecialidad("admin", "Ninguna", "/administracion/farmacia")).toBe(true);
  });

  it("el voluntario siempre accede al dashboard y al perfil", () => {
    expect(evaluarEspecialidad("voluntario", null, "/administracion")).toBe(true);
    expect(evaluarEspecialidad("voluntario", null, "/administracion/perfil")).toBe(true);
  });

  it("el voluntario sin especialidad (o 'Ninguna') queda restringido a dashboard y perfil", () => {
    expect(evaluarEspecialidad("voluntario", null, "/administracion/pacientes")).toBe(false);
    expect(evaluarEspecialidad("voluntario", "   ", "/administracion/pacientes")).toBe(false);
    expect(evaluarEspecialidad("voluntario", "Ninguna", "/administracion/pacientes")).toBe(false);
  });

  it("el voluntario nunca accede a brigadas, ni siquiera con especialidad", () => {
    expect(evaluarEspecialidad("voluntario", "Coordinación", "/administracion/brigadas")).toBe(false);
  });

  it("el voluntario accede al módulo que corresponde a su especialidad y a ningún otro", () => {
    expect(evaluarEspecialidad("voluntario", "Médico General", "/administracion/pacientes")).toBe(true);
    expect(evaluarEspecialidad("voluntario", "Médico General", "/administracion/inventario")).toBe(false);
    expect(evaluarEspecialidad("voluntario", "Farmacia", "/administracion/farmacia")).toBe(true);
    expect(evaluarEspecialidad("voluntario", "Bodega", "/administracion/inventario")).toBe(true);
    expect(evaluarEspecialidad("voluntario", "Actividades Infantiles", "/administracion/actividades-infantiles")).toBe(true);
  });

  // Coherencia: el filtro por especialidad existe para voluntarios, pero canAccessRoute exige
  // primero el permiso de rol y el voluntario solo tiene permisos de perfil.
  it("canAccessRoute permite a un voluntario con especialidad médica entrar a pacientes", () => {
    expect(canAccessRoute("voluntario", "/administracion/pacientes", "Médico General")).toBe(true);
  });
});
