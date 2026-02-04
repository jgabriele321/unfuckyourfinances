import Papa from "papaparse";

export interface ParsedCsv {
  headers: string[];
  rows: Record<string, string>[];
}

export function parseCsv(file: File): Promise<ParsedCsv> {
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (results.errors?.length) {
          reject(results.errors[0]);
          return;
        }
        const headers = results.meta.fields ?? [];
        resolve({
          headers,
          rows: results.data,
        });
      },
      error: (err) => reject(err),
    });
  });
}
