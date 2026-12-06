export type FieldValue = string;
export type Row = Record<string, FieldValue>;
export type FormValues = Record<string, FieldValue | Row[]>;
