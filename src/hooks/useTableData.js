import { useMemo, useState } from "react";

export function useTableData(records, getSearchableValues, initialPageSize = 50) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const filteredRecords = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return records;
    return records.filter((item) =>
      getSearchableValues(item).some((val) =>
        String(val ?? "").toLowerCase().includes(term)
      )
    );
  }, [records, query, getSearchableValues]);

  const pageCount = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const currentPage = Math.min(page, pageCount);

  const visibleRecords = useMemo(
    () =>
      filteredRecords.slice(
        (currentPage - 1) * pageSize,
        currentPage * pageSize
      ),
    [filteredRecords, currentPage, pageSize]
  );

  function handleSearch(val) {
    setQuery(val);
    setPage(1);
  }

  function handlePageSizeChange(newSize) {
    setPageSize(newSize);
    setPage(1);
  }

  return {
    query,
    setQuery: handleSearch,
    page: currentPage,
    setPage,
    pageSize,
    setPageSize: handlePageSizeChange,
    filteredRecords,
    visibleRecords,
  };
}