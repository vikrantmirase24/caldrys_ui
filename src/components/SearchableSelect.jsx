import { useEffect, useMemo, useRef, useState } from "react";

export function SearchableSelect({
    options = [],
    value,
    onChange,
    onSearchChange,
    isLoading = false,
    placeholder = "Select option",
    disabled = false,
    required = false,
    searchPlaceholder = "Type to search...",
    ariaInvalid = false,
    ariaDescribedBy,
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState("");
    const [lastSelectedOption, setLastSelectedOption] = useState(null);
    const containerRef = useRef(null);
    const inputRef = useRef(null);

    const selectedOption = useMemo(() => {
        const found = options.find((opt) => String(opt.value) === String(value));
        if (found) return found;
        if (
            lastSelectedOption &&
            String(lastSelectedOption.value) === String(value)
        ) {
            return lastSelectedOption;
        }
        return null;
    }, [options, value, lastSelectedOption]);

    const filteredOptions = useMemo(() => {
        if (typeof onSearchChange === "function") {
            return options;
        }
        const q = search.trim().toLowerCase();
        if (!q) return options;
        return options.filter((opt) => String(opt.label).toLowerCase().includes(q));
    }, [options, search, onSearchChange]);

    useEffect(() => {
        function handleClickOutside(event) {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setIsOpen(false);
                if (search !== "") {
                    setSearch("");
                    onSearchChange?.("");
                }
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [search, onSearchChange]);

    function handleSelect(option) {
        if (!option) {
            setLastSelectedOption(null);
            onChange("");
        } else {
            setLastSelectedOption(option);
            onChange(option.value);
        }
        setIsOpen(false);
        setSearch("");
        onSearchChange?.("");
    }

    function handleClear(event) {
        event.stopPropagation();
        if (disabled) return;
        setLastSelectedOption(null);
        onChange("");
        setSearch("");
        onSearchChange?.("");
        setIsOpen(false);
    }

    const hasValue = value !== "" && value !== null && value !== undefined;

    return (
        <div
            ref={containerRef}
            style={{ position: "relative", width: "100%" }}
        >
            {/* Native required validation ke liye hidden input */}
            {required && (
                <input
                    tabIndex={-1}
                    autoComplete="off"
                    value={value}
                    onChange={() => {}}
                    required
                    style={{
                        position: "absolute",
                        opacity: 0,
                        height: 0,
                        width: 0,
                        pointerEvents: "none",
                    }}
                />
            )}

            {/* Existing input design */}
            <input
                ref={inputRef}
                type="text"
                disabled={disabled}
                autoComplete="off"
                aria-haspopup="listbox"
                aria-expanded={isOpen}
                aria-invalid={ariaInvalid}
                aria-describedby={ariaDescribedBy}
                value={isOpen ? search : (selectedOption ? selectedOption.label : "")}
                placeholder={isOpen ? (selectedOption ? selectedOption.label : searchPlaceholder) : placeholder}
                onFocus={() => {
                    if (!disabled) {
                        setIsOpen(true);
                        setSearch("");
                    }
                }}
                onClick={() => {
                    if (!disabled && !isOpen) {
                        setIsOpen(true);
                        setSearch("");
                    }
                }}
                onChange={(e) => {
                    const nextSearch = e.target.value;
                    if (!isOpen) setIsOpen(true);
                    setSearch(nextSearch);
                    onSearchChange?.(nextSearch);
                }}
                onKeyDown={(e) => {
                    if (e.key === "Escape") {
                        setIsOpen(false);
                        setSearch("");
                        onSearchChange?.("");
                        inputRef.current?.blur();
                    } else if (e.key === "Enter" && isOpen && filteredOptions.length > 0) {
                        e.preventDefault();
                        handleSelect(filteredOptions[0]);
                    }
                }}
                style={{
                    width: "100%",
                    paddingRight: hasValue && !disabled ? "48px" : "28px",
                    cursor: disabled ? "not-allowed" : "text",
                }}
            />

            {/* Clear (×) button jab value selected ho */}
            {hasValue && !disabled && (
                <button
                    type="button"
                    aria-label="Clear selection"
                    title="Clear"
                    onMouseDown={(e) => {
                        e.preventDefault();
                        handleClear(e);
                    }}
                    style={{
                        position: "absolute",
                        right: "26px",
                        top: "50%",
                        transform: "translateY(-50%)",
                        border: "none",
                        background: "transparent",
                        color: "#64748b",
                        fontSize: "15px",
                        lineHeight: 1,
                        padding: "2px 4px",
                        cursor: "pointer",
                    }}
                >
                    ×
                </button>
            )}

            {/* Dropdown arrow */}
            <span
                aria-hidden="true"
                onClick={() => {
                    if (disabled) return;
                    if (isOpen) {
                        setIsOpen(false);
                        setSearch("");
                        onSearchChange?.("");
                    } else {
                        setIsOpen(true);
                        setSearch("");
                        inputRef.current?.focus();
                    }
                }}
                style={{
                    position: "absolute",
                    right: "10px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    fontSize: "10px",
                    color: "inherit",
                    opacity: 0.65,
                    cursor: disabled ? "not-allowed" : "pointer",
                    userSelect: "none",
                }}
            >
                {isOpen ? "▲" : "▼"}
            </span>

            {isOpen && (
                <div
                    role="listbox"
                    style={{
                        position: "absolute",
                        top: "calc(100% + 4px)",
                        left: 0,
                        right: 0,
                        zIndex: 1000,
                        backgroundColor: "#ffffff",
                        border: "1px solid #cbd5e1",
                        borderRadius: "8px",
                        boxShadow: "0 10px 25px rgba(15, 23, 42, 0.12)",
                        maxHeight: "220px",
                        overflowY: "auto",
                    }}
                >
                    {/* Deselect / Default empty option */}
                    {search.trim() === "" && !isLoading && (
                        <button
                            type="button"
                            role="option"
                            aria-selected={!hasValue}
                            onMouseDown={(e) => {
                                e.preventDefault();
                                handleSelect(null);
                            }}
                            style={{
                                width: "100%",
                                textAlign: "left",
                                padding: "8px 12px",
                                border: "none",
                                borderBottom: "1px solid #f1f5f9",
                                backgroundColor: !hasValue ? "#f8fafc" : "transparent",
                                color: "#64748b",
                                fontSize: "14px",
                                cursor: "pointer",
                            }}
                            onMouseEnter={(e) => {
                                e.currentTarget.style.backgroundColor = "#f8fafc";
                            }}
                            onMouseLeave={(e) => {
                                e.currentTarget.style.backgroundColor = !hasValue ? "#f8fafc" : "transparent";
                            }}
                        >
                            {placeholder}
                        </button>
                    )}

                    {isLoading ? (
                        <div style={{ padding: "8px 12px", fontSize: "13px", color: "#64748b" }}>
                            Searching...
                        </div>
                    ) : filteredOptions.length > 0 ? (
                        filteredOptions.map((option) => {
                            const isSelected = String(option.value) === String(value);
                            return (
                                <button
                                    key={option.value}
                                    type="button"
                                    role="option"
                                    aria-selected={isSelected}
                                    onMouseDown={(e) => {
                                        e.preventDefault();
                                        handleSelect(option);
                                    }}
                                    style={{
                                        width: "100%",
                                        textAlign: "left",
                                        padding: "8px 12px",
                                        border: "none",
                                        backgroundColor: isSelected ? "#fff7ed" : "transparent",
                                        color: isSelected ? "#c2410c" : "#0f172a",
                                        fontWeight: isSelected ? 600 : 400,
                                        fontSize: "14px",
                                        cursor: "pointer",
                                    }}
                                    onMouseEnter={(e) => {
                                        if (!isSelected) e.currentTarget.style.backgroundColor = "#f8fafc";
                                    }}
                                    onMouseLeave={(e) => {
                                        if (!isSelected) e.currentTarget.style.backgroundColor = "transparent";
                                    }}
                                >
                                    {option.label}
                                </button>
                            );
                        })
                    ) : (
                        <div style={{ padding: "8px 12px", fontSize: "13px", color: "#64748b" }}>
                            No results found
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}