import { useTheme } from "@/theme/ThemeContext";
import { labelValuePair } from "@/utils/models";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import CustomModal from "./CustomModal";
import SearchBar from "./SearchBar";
import SelectBox from "./SelectBox";
import { TextType, ThemedText } from "./ThemedText";
import { ThemedView } from "./ThemedView";

interface FilteredSelectionModalProps {
  open: boolean;
  setOpen: (open: boolean) => void;
  title: string;
  placeholder: string;
  allOptions: labelValuePair[];
  selectedValue: labelValuePair | undefined;
  onSelect: (value: labelValuePair | undefined) => void;
  defaultOption: labelValuePair;
  showSearch?: boolean;
  clearOnReselect?: boolean;
  decorationText?: string;
}

const FilteredSelectionModal = ({
  open,
  setOpen,
  title,
  placeholder,
  allOptions,
  selectedValue,
  onSelect,
  defaultOption,
  showSearch = true,
  clearOnReselect = true,
  decorationText,
}: FilteredSelectionModalProps) => {
  const { theme } = useTheme();
  const [searchText, setSearchText] = useState("");
  const [filteredOptions, setFilteredOptions] =
    useState<labelValuePair[]>(allOptions);

  useEffect(() => {
    if (searchText.trim() === "") {
      setFilteredOptions(allOptions);
      return;
    }
    const filtered = allOptions.filter((option) =>
      option.label.toLowerCase().includes(searchText.toLowerCase()),
    );
    setFilteredOptions(filtered);
  }, [searchText, allOptions]);

  const handleSelect = (value: labelValuePair | undefined) => {
    if (clearOnReselect && selectedValue?.value === value?.value) {
      onSelect(defaultOption);
      return;
    }
    onSelect(value);
  };

  const handleClose = () => {
    setOpen(false);
    setSearchText("");
  };

  return (
    <CustomModal
      open={open}
      title={title}
      onClose={handleClose}
      body={
        <ThemedView
          style={{
            borderWidth: 1,
            borderColor: decorationText ? theme.outlineVariant : theme.outline,
            borderRadius: 16,
            padding: 12,
            gap: 12,
          }}
        >
          {decorationText && (
            <ThemedView
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                padding: 14,
                borderRadius: 14,
                backgroundColor: theme.primaryContainer,
              }}
            >
              <ThemedView
                style={{
                  width: 48,
                  height: 48,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 24,
                  backgroundColor: theme.background,
                }}
              >
                <Ionicons
                  name="language-outline"
                  size={26}
                  color={theme.onPrimaryContainer}
                />
              </ThemedView>
              <ThemedText
                type={TextType.SM}
                style={{ flex: 1, color: theme.onPrimaryContainer }}
              >
                {decorationText}
              </ThemedText>
            </ThemedView>
          )}
          {showSearch && (
            <SearchBar
              searchText={searchText}
              setSearchText={setSearchText}
              placeholder={placeholder}
            />
          )}
          <ThemedView
            style={
              decorationText
                ? {
                    padding: 8,
                    borderRadius: 14,
                    backgroundColor: theme.surfaceVariant,
                  }
                : undefined
            }
          >
            <SelectBox
              options={filteredOptions}
              sel={selectedValue}
              setSel={handleSelect}
              isWrap
            />
          </ThemedView>
        </ThemedView>
      }
    />
  );
};

export default FilteredSelectionModal;
