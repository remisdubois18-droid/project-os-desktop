/** Types lisibles des bases LibreOffice, à part pour que la page isolée ne charge pas les contrôles de la partie locale. */
export const ODB_ENGINE_KINDS = {
  CHAR: 'text', VARCHAR: 'text', LONGVARCHAR: 'text',
  TINYINT: 'integer', SMALLINT: 'integer', INTEGER: 'integer', BIGINT: 'integer',
  NUMERIC: 'decimal', DECIMAL: 'decimal', REAL: 'float', FLOAT: 'float', DOUBLE: 'float',
  BOOLEAN: 'boolean', BIT: 'boolean', DATE: 'local-datetime', TIMESTAMP: 'local-datetime',
} as const;
