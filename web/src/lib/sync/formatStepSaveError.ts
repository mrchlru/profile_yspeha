import { SessionStateError } from "@/lib/sync/sessionStateError";
import {
  ServerRejectedError,
  UNSTABLE_CONNECTION_MESSAGE,
  UnstableConnectionError,
} from "@/lib/sync/unstableConnection";

/** Текст ошибки для UI при неудачном сохранении шага. */
export function formatStepSaveError(error: unknown): string {
  if (error instanceof SessionStateError) {
    return error.message;
  }
  if (error instanceof ServerRejectedError) {
    if (error.status === 400) {
      return `Проверьте заполнение полей: ${error.message}`;
    }
    if (error.status === 403 || error.status === 410) {
      return error.message;
    }
    return error.message.length > 0 ? error.message : UNSTABLE_CONNECTION_MESSAGE;
  }
  if (error instanceof UnstableConnectionError) {
    return error.message;
  }
  return UNSTABLE_CONNECTION_MESSAGE;
}
