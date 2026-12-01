"use client";

import {
  ADDRESS_AUTOCOMPLETE_MIN_LENGTH,
  buildAddressSearchUrl,
  parseAddressSearchResponse,
  type AddressSuggestion,
} from "@kozo/shared";
import {
  useEffect,
  useState,
  type ChangeEvent,
  type ComponentProps,
  type KeyboardEvent,
} from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/lib/i18n";

const DEBOUNCE_MS = 250;

type AddressAutocompleteProps = {
  id: string;
  label: string;
  error?: string | undefined;
  // react-hook-form registration of the field (name, ref, onChange, onBlur).
  inputProps: ComponentProps<typeof Input>;
  onSelect: (suggestion: AddressSuggestion) => void;
};

// Address field with suggestions from the French address service, called
// directly from the browser (no key, CORS open). Typing by hand still works if
// the service is unavailable: the server then geocodes the address on save.
export function AddressAutocomplete({
  id,
  label,
  error,
  inputProps,
  onSelect,
}: AddressAutocompleteProps) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [unavailable, setUnavailable] = useState(false);

  const listId = `${id}-suggestions`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  useEffect(() => {
    const text = query.trim();
    if (text.length < ADDRESS_AUTOCOMPLETE_MIN_LENGTH) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(buildAddressSearchUrl(text, { autocomplete: true }), {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("address service unavailable");
        const list = parseAddressSearchResponse(await response.json());
        setSuggestions(list);
        setActive(-1);
        setOpen(list.length > 0);
        setUnavailable(false);
      } catch {
        if (controller.signal.aborted) return;
        setSuggestions([]);
        setOpen(false);
        setUnavailable(true);
      }
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const choose = (suggestion: AddressSuggestion) => {
    onSelect(suggestion);
    setOpen(false);
    setActive(-1);
  };

  const handleChange = async (event: ChangeEvent<HTMLInputElement>) => {
    await inputProps.onChange?.(event);
    const value = event.target.value;
    setQuery(value);
    if (value.trim().length < ADDRESS_AUTOCOMPLETE_MIN_LENGTH) {
      setSuggestions([]);
      setOpen(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" && suggestions.length > 0) {
      event.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % suggestions.length);
    } else if (event.key === "ArrowUp" && suggestions.length > 0) {
      event.preventDefault();
      setOpen(true);
      setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (event.key === "Enter" && open && active >= 0) {
      event.preventDefault();
      const suggestion = suggestions[active];
      if (suggestion) choose(suggestion);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    }
  };

  const describedBy = [hintId, error ? errorId : null].filter(Boolean).join(" ");

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          {...inputProps}
          id={id}
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onBlur={(event) => {
            setOpen(false);
            inputProps.onBlur?.(event);
          }}
        />
        <ul
          id={listId}
          role="listbox"
          aria-label={t("campuses.address.suggestions")}
          hidden={!open}
          className="bg-popover text-popover-foreground absolute z-10 mt-1 grid w-full overflow-hidden rounded-lg border shadow-md"
        >
          {suggestions.map((suggestion, index) => (
            <li
              key={`${suggestion.label}-${index}`}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              // mousedown, not click: runs before the input loses focus.
              onMouseDown={(event) => {
                event.preventDefault();
                choose(suggestion);
              }}
              className="aria-selected:bg-muted hover:bg-muted cursor-pointer px-3 py-2 text-sm"
            >
              {suggestion.label}
            </li>
          ))}
        </ul>
      </div>
      <p id={hintId} className="text-muted-foreground text-sm">
        {unavailable ? t("campuses.address.unavailable") : t("campuses.address.hint")}
      </p>
      {error ? (
        <p id={errorId} role="alert" className="text-destructive text-sm">
          {t(error)}
        </p>
      ) : null}
    </div>
  );
}
