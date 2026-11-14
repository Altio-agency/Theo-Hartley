// A French (or any other) dictionary must have exactly the same keys as English.
// The compiler checks this: `const fr: Messages = {...}` fails when a key is missing or extra.
export type DeepString<T> = T extends string
  ? string
  : T extends readonly (infer U)[]
    ? DeepString<U>[]
    : T extends object
      ? { [K in keyof T]: DeepString<T[K]> }
      : T;
