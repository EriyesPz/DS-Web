import { describe, expect, it } from "vitest";
import {
  formatSortableDate,
  generateCleanCode,
  generateCleanToken,
  validateHondurasDNI,
} from "./codingUtils";

describe("validateHondurasDNI", () => {
  it("considera válido un DNI vacío porque el campo es opcional", () => {
    expect(validateHondurasDNI("").isValid).toBe(true);
  });

  it("acepta un DNI de 13 dígitos con departamento y año válidos", () => {
    expect(validateHondurasDNI("0801199012345").isValid).toBe(true);
    expect(validateHondurasDNI("0801-1990-12345").isValid).toBe(true);
  });

  it("rechaza longitudes distintas de 13 dígitos e indica cuántos se ingresaron", () => {
    const resultado = validateHondurasDNI("080119901234");
    expect(resultado.isValid).toBe(false);
    expect(resultado.message).toContain("13 dígitos");
    expect(resultado.message).toContain("12");
  });

  it("rechaza códigos de departamento fuera del rango 01-18", () => {
    expect(validateHondurasDNI("0001199012345").isValid).toBe(false);
    expect(validateHondurasDNI("1901199012345").isValid).toBe(false);
  });

  it("acepta los 18 departamentos oficiales", () => {
    for (let numero = 1; numero <= 18; numero++) {
      const codigo = String(numero).padStart(2, "0");
      expect(validateHondurasDNI(`${codigo}01199012345`).isValid, codigo).toBe(true);
    }
  });

  it("rechaza años anteriores a 1900 o posteriores al año actual", () => {
    const anioFuturo = new Date().getFullYear() + 1;
    expect(validateHondurasDNI("0801189912345").isValid).toBe(false);
    expect(validateHondurasDNI(`0801${anioFuturo}12345`).isValid).toBe(false);
  });
});

describe("generateCleanCode", () => {
  it("genera prefijo en mayúsculas más secuencia rellenada con ceros", () => {
    expect(generateCleanCode("med", 7)).toBe("MED-0007");
    expect(generateCleanCode("VTA", "42", 6)).toBe("VTA-000042");
  });

  it("elimina del prefijo los caracteres no permitidos", () => {
    expect(generateCleanCode(" m e/d! ", 1)).toBe("MED-0001");
  });
});

describe("generateCleanToken", () => {
  it("genera un token con la longitud pedida", () => {
    expect(generateCleanToken()).toHaveLength(8);
    expect(generateCleanToken(12)).toHaveLength(12);
  });

  it("nunca incluye caracteres ambiguos (0, 1, 2, I, L, O, U, Z)", () => {
    const tokenLargo = generateCleanToken(2000);
    const caracteresAmbiguosEncontrados = [...new Set(tokenLargo)].filter((caracter) =>
      /[012ILOUZ]/.test(caracter)
    );
    expect(caracteresAmbiguosEncontrados).toEqual([]);
  });
});

describe("formatSortableDate", () => {
  it("devuelve cadena vacía para fechas nulas, vacías o inválidas", () => {
    expect(formatSortableDate(null)).toBe("");
    expect(formatSortableDate(undefined)).toBe("");
    expect(formatSortableDate("no es una fecha")).toBe("");
  });

  it("formatea una fecha como AAAA-MM-DD", () => {
    expect(formatSortableDate(new Date(2026, 6, 4))).toBe("2026-07-04");
  });

  // Una fecha de calendario "AAAA-MM-DD" (como la devuelve la base de datos) debe conservar su día.
  it("conserva el día de una fecha de calendario recibida como texto AAAA-MM-DD", () => {
    expect(formatSortableDate("2026-01-15")).toBe("2026-01-15");
  });
});
