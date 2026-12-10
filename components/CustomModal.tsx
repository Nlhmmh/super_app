import { useTheme } from "@/theme/ThemeContext";
import { useCommonStyles } from "@/utils/useCommonStyles";
import { Ionicons } from "@expo/vector-icons";
import IconButton from "@/components/IconButton";
import { Modal, ModalProps, Pressable, StyleSheet, View } from "react-native";
import { StyleProps } from "react-native-reanimated";
import CustomButton from "./CustomButton";
import Pad from "./Pad";
import { TextType, ThemedText } from "./ThemedText";
import { ThemedView } from "./ThemedView";
import { useTranslation } from "react-i18next";

const CustomModal = ({
  open,
  onClose,
  icon,
  title,
  description,
  buttonTitle,
  buttonLoading,
  body,
  errMsg,
  onConfirm,
  flexStart = false,
  atBottom = false,
  centered = false,
  ...props
}: ModalProps & {
  open: boolean;
  onClose: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  title?: string;
  description?: string;
  buttonTitle?: string;
  buttonLoading?: boolean;
  body?: React.ReactNode;
  errMsg?: string;
  onConfirm?: () => void;
  flexStart?: boolean;
  atBottom?: boolean;
  centered?: boolean;
}) => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const commonStyles = useCommonStyles();

  const atBottomStyle: StyleProps = {
    position: "absolute",
    bottom: 0,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    width: "100%",
  };

  return (
    <Modal
      visible={open}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      {...props}
    >
      <View
        style={{
          flex: 1,
          justifyContent: centered ? "center" : "flex-end",
          alignItems: "center",
          backgroundColor: "rgba(0, 0, 0, 0.5)",
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("general.close")}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View
          style={{
            backgroundColor: theme.background,
            padding: 16,
            alignItems: flexStart ? undefined : "center",
            zIndex: 1000,
            ...(centered
              ? {
                  width: "90%",
                  maxHeight: "90%",
                  borderRadius: 24,
                }
              : atBottom
                ? atBottomStyle
                : {
                    // flex: 1,
                    width: "100%",
                    maxHeight: "90%",
                    borderRadius: 24,
                    marginBottom: 36,
                  }),
            ...commonStyles.shadow,
          }}
        >
          <IconButton
            onIcon="close"
            offIcon="close"
            size={24}
            accessibilityLabel={t("general.close")}
            onPress={onClose}
            hitSlop={12}
            animatePress
            showShadow={false}
            style={{
              position: "absolute",
              top: 16,
              right: 10,
              zIndex: 1,
            }}
          />
          {icon && (
            <>
              <Ionicons name={icon} size={42} color={theme.background} />
              <Pad height={16} />
            </>
          )}
          {title && (
            <>
              <ThemedText bold type={TextType.XL}>
                {title}
              </ThemedText>
              <Pad height={8} />
            </>
          )}
          {description && (
            <>
              <ThemedText
                subBold
                type={TextType.SM}
                style={{ width: "60%", textAlign: "center" }}
              >
                {description}
              </ThemedText>
              <Pad height={24} />
            </>
          )}
          {body && <ThemedView style={{ width: "100%" }}>{body}</ThemedView>}
          {errMsg && (
            <>
              <ThemedText
                type={TextType.SM}
                style={{ color: theme.error, textAlign: "center" }}
              >
                {errMsg}
              </ThemedText>
            </>
          )}
          {buttonTitle && (
            <>
              <Pad height={16} />
              <CustomButton
                title={buttonTitle}
                stretch
                large
                onPress={onConfirm ? onConfirm : onClose}
                loading={buttonLoading}
                disabled={buttonLoading}
              />
            </>
          )}
        </View>
      </View>
    </Modal>
  );
};

export default CustomModal;
