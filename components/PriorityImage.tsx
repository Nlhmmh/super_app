import { Image, ImageProps } from "expo-image";
import { useState } from "react";
import { TextType, ThemedText } from "./ThemedText";
import { ThemedView } from "./ThemedView";

const PriorityImage = ({
  source,
  fallbackSource,
  style,
  ...props
}: ImageProps & {
  source: ImageProps["source"];
  fallbackSource?: ImageProps["source"];
  style?: object;
}) => {
  const [error, setError] = useState<boolean>(false);
  return (
    <ThemedView
      style={[style, { alignItems: "center", justifyContent: "center" }]}
    >
      {!error ? (
        <Image
          source={source}
          style={style}
          cachePolicy="memory-disk"
          contentFit="cover"
          recyclingKey={
            typeof source === "object" &&
            source !== null &&
            "uri" in source
              ? String(source.uri)
              : "radio-fallback"
          }
          priority="high"
          onError={() => setError(true)}
          {...props}
        />
      ) : fallbackSource ? (
        <Image
          source={fallbackSource}
          style={style}
          cachePolicy="memory"
          contentFit="cover"
          {...props}
        />
      ) : (
        <ThemedText type={TextType.ERROR}>No Image</ThemedText>
      )}
    </ThemedView>
  );
};

export default PriorityImage;
