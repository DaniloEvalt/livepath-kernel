interface Column<T> {
  header: string;
  accessor: keyof T | ((row: T) => React.ReactNode);
  className?: string;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
}

export default function DataTable<T extends { id?: string }>({
  columns,
  data,
  onRowClick,
  emptyMessage = "Nenhum registro encontrado",
}: DataTableProps<T>) {
  return (
    <div className="overflow-x-auto rounded-2xl glass-card">
      <table className="min-w-full divide-y divide-gray-200/50 dark:divide-white/5">
        <thead className="bg-gray-50/50 dark:bg-slate-800/50 backdrop-blur-sm">
          <tr>
            {columns.map((col, i) => (
              <th
                key={i}
                className="px-6 py-4 text-left text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400"
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 dark:divide-white/5 bg-white/40 dark:bg-slate-800/40">
          {data.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-6 py-12 text-center text-sm font-medium text-gray-400 dark:text-slate-500">
                <div className="flex flex-col items-center justify-center space-y-2">
                  <span className="text-2xl">📭</span>
                  <span>{emptyMessage}</span>
                </div>
              </td>
            </tr>
          ) : (
            data.map((row, rowIdx) => (
              <tr
                key={row.id ?? rowIdx}
                className={onRowClick ? "cursor-pointer group hover:bg-white/80 dark:hover:bg-slate-700/50 transition-colors duration-200" : "hover:bg-white/60 dark:hover:bg-slate-700/30 transition-colors duration-200"}
                onClick={() => onRowClick?.(row)}
              >
                {columns.map((col, colIdx) => (
                  <td key={colIdx} className={`px-6 py-4 text-sm font-medium text-gray-700 dark:text-slate-300 ${col.className ?? ""}`}>
                    {typeof col.accessor === "function"
                      ? col.accessor(row)
                      : (row[col.accessor] as React.ReactNode)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
