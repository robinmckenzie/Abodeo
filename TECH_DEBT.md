# Tech debt

Known shortcuts in the code that work today but should be cleaned up. Each
entry says what the shortcut is and what to do about it.

## Duplicated calendar-date primitives

`due-date.ts` and `appointments-api.ts` each implement date validation,
parsing, padding and day arithmetic. Share date-only validation and arithmetic
in a neutral module, and keep appointment wall-time handling separate.
