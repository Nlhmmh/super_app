import { TextType, ThemedText } from "@/components/ThemedText";
import {
  deleteHealthProfile,
  loadHealthProfile,
  saveHealthProfile,
} from "@/services/health-lifestyle/healthProfileStore";
import { loadHealthSettings } from "@/services/health-lifestyle/healthSettingsStore";
import {
  HealthProfile,
  ActivityLevel,
  FormulaSex,
  MeasurementSystem,
} from "@/utils/health-lifestyle/healthTypes";
import { validateHealthInputs, parseNumericInput } from "@/utils/health-lifestyle/healthValidation";
import {
  convertMeasurementFields,
  measurementFieldsToMetric,
} from "@/utils/health-lifestyle/measurementConversion";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, View } from "react-native";
import { useTranslation } from "react-i18next";
import {
  HealthButton,
  HealthCard,
  HealthChoice,
  HealthField,
  HealthHeading,
  HealthNotice,
  HealthPage,
} from "./HealthUI";

const ACTIVITY_LEVELS: ActivityLevel[] = [
  "sedentary",
  "light",
  "moderate",
  "very",
  "extra",
];

export default function HealthProfileScreen() {
  const { t } = useTranslation();
  const [age, setAge] = useState("");
  const [formulaSex, setFormulaSex] = useState<FormulaSex>("female");
  const [height, setHeight] = useState("");
  const [inches, setInches] = useState("");
  const [weight, setWeight] = useState("");
  const [activityLevel, setActivityLevel] =
    useState<ActivityLevel>("moderate");
  const [units, setUnits] = useState<MeasurementSystem>("metric");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([loadHealthProfile(), loadHealthSettings()])
      .then(([profile, settings]) => {
        if (!active) return;
        const nextUnits = profile?.measurementSystem ?? settings.measurementSystem;
        setUnits(nextUnits);
        if (profile) {
          setAge(String(profile.age));
          setFormulaSex(profile.formulaSex);
          setActivityLevel(profile.activityLevel);
          const fields =
            nextUnits === "metric"
              ? {
                  height: profile.heightCm.toFixed(1),
                  inches: "",
                  weight: profile.weightKg.toFixed(1),
                }
              : convertMeasurementFields(
                  {
                    height: profile.heightCm.toFixed(1),
                    inches: "",
                    weight: profile.weightKg.toFixed(1),
                  },
                  "metric",
                  "imperial",
                );
          setHeight(fields.height);
          setInches(fields.inches);
          setWeight(fields.weight);
        }
        setLoading(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        console.error("Could not load health profile:", cause);
        setError(t("healthLifestyle.profileLoadError"));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t]);

  function changeUnits(next: MeasurementSystem) {
    const converted = convertMeasurementFields(
      { height, inches, weight },
      units,
      next,
    );
    setHeight(converted.height);
    setInches(converted.inches);
    setWeight(converted.weight);
    setUnits(next);
    setSaved(false);
  }

  function getMetricValues() {
    return measurementFieldsToMetric({ height, inches, weight }, units);
  }

  async function saveProfile() {
    const values = getMetricValues();
    const inputError = validateHealthInputs({
      age: parseNumericInput(age),
      ...values,
    });
    if (inputError) {
      setError(t(`healthLifestyle.validation.${inputError}`));
      setSaved(false);
      return;
    }
    const profile: HealthProfile = {
      age: Number(age),
      formulaSex,
      optionalSex: "unspecified",
      heightCm: values.heightCm!,
      weightKg: values.weightKg!,
      activityLevel,
      measurementSystem: units,
    };
    try {
      await saveHealthProfile(profile);
      setError(null);
      setSaved(true);
    } catch (cause) {
      console.error("Could not save health profile:", cause);
      setError(t("healthLifestyle.profileSaveError"));
      setSaved(false);
    }
  }

  function confirmDeleteProfile() {
    Alert.alert(
      t("healthLifestyle.deleteProfileTitle"),
      t("healthLifestyle.deleteProfileConfirm"),
      [
        { text: t("general.cancel"), style: "cancel" },
        {
          text: t("healthLifestyle.deleteProfileTitle"),
          style: "destructive",
          onPress: () => {
            void deleteHealthProfile()
              .then(() => {
                setAge("");
                setHeight("");
                setInches("");
                setWeight("");
                setError(null);
                setSaved(false);
              })
              .catch((cause: unknown) => {
                console.error("Could not delete health profile:", cause);
                setError(t("healthLifestyle.profileDeleteError"));
              });
          },
        },
      ],
    );
  }

  return (
    <HealthPage title={t("healthLifestyle.profileTitle")} showHelp>
      {loading ? (
        <HealthNotice>{t("healthLifestyle.loading")}</HealthNotice>
      ) : null}
      <HealthNotice>{t("healthLifestyle.profilePrivacy")}</HealthNotice>
      {error ? <HealthNotice tone="error">{error}</HealthNotice> : null}
      {saved ? (
        <HealthNotice>{t("healthLifestyle.profileSaved")}</HealthNotice>
      ) : null}
      <HealthCard>
        <HealthHeading>{t("healthLifestyle.profileFields")}</HealthHeading>
        <HealthField
          label={t("healthLifestyle.age")}
          value={age}
          onChangeText={(value) => {
            setAge(value);
            setSaved(false);
          }}
          unit={t("healthLifestyle.units.years")}
          keyboardType="number-pad"
        />
        <ThemedText bold>{t("healthLifestyle.formulaSex")}</ThemedText>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {(["female", "male"] as const).map((value) => (
            <HealthChoice
              key={value}
              label={t(`healthLifestyle.sex.${value}`)}
              selected={formulaSex === value}
              onPress={() => {
                setFormulaSex(value);
                setSaved(false);
              }}
            />
          ))}
        </View>
        <ThemedText type={TextType.SM}>
          {t("healthLifestyle.formulaSexExplanation")}
        </ThemedText>
        <ThemedText bold>{t("healthLifestyle.measurementSystem")}</ThemedText>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {(["metric", "imperial"] as const).map((value) => (
            <HealthChoice
              key={value}
              label={t(`healthLifestyle.units.${value}`)}
              selected={units === value}
              onPress={() => changeUnits(value)}
            />
          ))}
        </View>
        <HealthField
          label={t("healthLifestyle.height")}
          value={height}
          onChangeText={(value) => {
            setHeight(value);
            setSaved(false);
          }}
          unit={units === "metric" ? t("healthLifestyle.units.cm") : t("healthLifestyle.units.ft")}
        />
        {units === "imperial" ? (
          <HealthField
            label={t("healthLifestyle.inches")}
            value={inches}
            onChangeText={(value) => {
              setInches(value);
              setSaved(false);
            }}
            unit={t("healthLifestyle.units.in")}
          />
        ) : null}
        <HealthField
          label={t("healthLifestyle.weight")}
          value={weight}
          onChangeText={(value) => {
            setWeight(value);
            setSaved(false);
          }}
          unit={units === "metric" ? t("healthLifestyle.units.kg") : t("healthLifestyle.units.lb")}
        />
        <ThemedText bold>{t("healthLifestyle.activityLevel")}</ThemedText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {ACTIVITY_LEVELS.map((value) => (
            <HealthChoice
              key={value}
              label={t(`healthLifestyle.activity.${value}.title`)}
              selected={activityLevel === value}
              style={{ flexBasis: "48%" }}
              onPress={() => {
                setActivityLevel(value);
                setSaved(false);
              }}
            />
          ))}
        </View>
        <HealthButton
          label={t("healthLifestyle.saveProfile")}
          onPress={() => void saveProfile()}
          disabled={loading}
        />
        <HealthButton
          label={t("healthLifestyle.deleteProfileTitle")}
          variant="tertiary"
          onPress={confirmDeleteProfile}
          disabled={loading}
        />
        <HealthButton
          label={t("healthLifestyle.historyTitle")}
          variant="secondary"
          onPress={() => router.push("/health-lifestyle/history" as never)}
        />
      </HealthCard>
    </HealthPage>
  );
}
