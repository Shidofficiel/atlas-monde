// Reads table 1 of the V-Dem Democracy Report (« Regimes of the World ») from the text that
// `pdftotext -layout` gives for its page: four columns side by side, one class per column.
// Pure: no network, no file. The page is checked against its SHA-256 before it gets here.

/** Column order of the table: Liberal, Electoral democracies, then Electoral, Closed autocracies. */
const CLASS_OF_COLUMN = ["LD", "ED", "EA", "CA"] as const;

/** Fewer rows than this means the extraction has shifted, not that V-Dem listed fewer countries. */
const MIN_ROWS = 170;

/** A cell may start a few characters before the header of its column (names are left-aligned). */
const COLUMN_TOLERANCE = 3;

/** The arrows of the « ERT » columns come out as private-use characters: blank them. */
const PRIVATE_USE_CHARACTERS = /[\uE000-\uF8FF]/g;

/** A name, at least 2 spaces, then the printed class with its optional +/- (grey zone). */
const CELL_PATTERN = /(\S.*?)\s{2,}((?:LD|ED|EA|CA)[+-]?)(?=\s|$)/g;

export type TableRow = {
  /** Country name as printed, typos included. */
  name: string;
  /** Class as printed: LD, ED+, EA-, CA... */
  cell: string;
  /** 0 to 3, left to right. */
  column: number;
};

/** Start of each « COUNTRY » header: the left edge of the four columns. */
function columnStarts(lines: readonly string[]): {
  starts: number[];
  firstRow: number;
} {
  const header = lines.findIndex((l) => l.split("COUNTRY").length - 1 === 4);
  if (header < 0)
    throw new Error(
      "V-Dem : en-tête du tableau 1 introuvable (4 colonnes « COUNTRY » attendues)",
    );
  const starts = [...(lines[header] ?? "").matchAll(/COUNTRY/g)].map(
    (m) => m.index,
  );
  return { starts, firstRow: header + 1 };
}

function columnOf(start: number, starts: readonly number[]): number {
  let column = 0;
  starts.forEach((s, i) => {
    if (s <= start + COLUMN_TOLERANCE) column = i;
  });
  return column;
}

function rowsOfLine(line: string, starts: readonly number[]): TableRow[] {
  return [...line.matchAll(CELL_PATTERN)].map((m) => ({
    name: (m[1] ?? "").trim(),
    cell: m[2] ?? "",
    column: columnOf(m.index, starts),
  }));
}

/** Every row of the table, column by column and top to bottom. Throws if a class sits in the wrong column. */
export function parseRegimeTable(pageText: string): TableRow[] {
  const lines = pageText.replace(PRIVATE_USE_CHARACTERS, " ").split("\n");
  const { starts, firstRow } = columnStarts(lines);
  const rows = lines
    .slice(firstRow)
    .flatMap((l) => rowsOfLine(l, starts))
    .sort((a, b) => a.column - b.column);
  for (const row of rows) {
    if (!row.cell.startsWith(CLASS_OF_COLUMN[row.column] ?? "?"))
      throw new Error(
        `V-Dem : « ${row.name} » porte la classe ${row.cell} dans la colonne ${CLASS_OF_COLUMN[row.column]} (colonne ${row.column + 1})`,
      );
  }
  if (rows.length < MIN_ROWS)
    throw new Error(
      `V-Dem : ${rows.length} lignes lues dans le tableau, au moins ${MIN_ROWS} attendues`,
    );
  return rows;
}
