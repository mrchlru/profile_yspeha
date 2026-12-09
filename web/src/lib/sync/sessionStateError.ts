/**
 * Клиент потерял sessionId / код / ФИО — сохранение на сервер невозможно.
 * Не путать с сетевой ошибкой: нужен повторный вход по коду.
 */
export class SessionStateError extends Error {
  constructor(
    message: string = "Сессия потеряна, вернитесь на главную и введите код заново"
  ) {
    super(message);
    this.name = "SessionStateError";
  }
}
