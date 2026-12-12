import CustomButton from "@/components/CustomButton";
import FilteredSelectionModal from "@/components/FilteredSelectionModal";
import { TextType } from "@/components/ThemedText";
import { useLanguage } from "@/contexts/LanguageContext";
import { DEVICE_LANGUAGES, isLanguageSupported } from "@/i18n";
import { labelValuePair } from "@/utils/models";
import { changeLanguage } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { SettingCard } from "./SettingsLayout";

export function SettingsLanguage() {
  const { t } = useTranslation();
  const { language, saveLanguage } = useLanguage();
  const [openDeviceLanguageModal, setOpenDeviceLanguageModal] = useState(false);
  const selectedDeviceLanguage =
    DEVICE_LANGUAGES.find((option) => option.value === language) ??
    DEVICE_LANGUAGES[0];

  const handleDeviceLanguageSelect = async (
    option: labelValuePair | undefined,
  ) => {
    if (!option || !isLanguageSupported(option.value)) return;
    setOpenDeviceLanguageModal(false);
    await changeLanguage(option.value);
    await saveLanguage(option.value);
  };

  return (
    <>
      <SettingCard
        title={t("general.device-language")}
        subtitle={t("settings.language-description")}
        icon="language"
        onPress={() => setOpenDeviceLanguageModal(true)}
      >
        <CustomButton
          title={
            DEVICE_LANGUAGES.find((v) => v.value === language)?.label ||
            DEVICE_LANGUAGES[0].label
          }
          accessibilityLabel={t("general.device-language")}
          onPress={() => setOpenDeviceLanguageModal(true)}
          variant="primary"
          size="small"
          textType={TextType.SM}
          style={{ maxWidth: 120 }}
          showShadow={false}
        />
      </SettingCard>
      <FilteredSelectionModal
        open={openDeviceLanguageModal}
        setOpen={setOpenDeviceLanguageModal}
        title={t("general.select-device-language")}
        placeholder={t("general.search-device-language")}
        allOptions={DEVICE_LANGUAGES}
        selectedValue={selectedDeviceLanguage}
        onSelect={handleDeviceLanguageSelect}
        defaultOption={DEVICE_LANGUAGES[0]}
        showSearch={false}
        clearOnReselect={false}
        decorationText={t("general.language-selection-hint")}
      />
    </>
  );
}
