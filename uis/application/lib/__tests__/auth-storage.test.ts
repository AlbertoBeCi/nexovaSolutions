import { clearToken, getToken, setToken, subscribeToken } from "@/lib/auth-storage";

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});
afterEach(() => jest.restoreAllMocks());

describe("auth-storage", () => {
  it("guarda indicador de sesion sin exponer el JWT en localStorage", () => {
    expect(getToken()).toBeNull();

    setToken("secret-jwt-should-not-be-stored");
    expect(getToken()).toBe("1");
    expect(window.localStorage.getItem("nexova_auth_token")).toBeNull();

    clearToken();
    expect(getToken()).toBeNull();
  });

  it("sobrescribe el indicador de sesion limpiando almacenamiento legado", () => {
    window.localStorage.setItem("nexova_auth_token", "legacy-jwt");
    setToken("uno");
    setToken("dos");

    expect(getToken()).toBe("1");
    expect(window.localStorage.getItem("nexova_auth_token")).toBeNull();
  });

  it("notifica a los suscriptores al guardar y al borrar", () => {
    const listener = jest.fn();
    subscribeToken(listener);

    setToken("abc");
    clearToken();

    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("notifica a todos los suscriptores", () => {
    const [a, b] = [jest.fn(), jest.fn()];
    subscribeToken(a);
    subscribeToken(b);

    setToken("abc");

    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it("deja de notificar tras cancelar la suscripción", () => {
    const listener = jest.fn();
    const unsubscribe = subscribeToken(listener);

    unsubscribe();
    setToken("abc");

    expect(listener).not.toHaveBeenCalled();
  });

  it("no rompe si storage lanza (modo privado, almacenamiento bloqueado)", () => {
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    jest.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    const listener = jest.fn();
    subscribeToken(listener);

    expect(getToken()).toBeNull();
    expect(() => setToken("abc")).not.toThrow();
    expect(() => clearToken()).not.toThrow();
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
