import { Image, ImageProps } from "expo-image";

export const IMAGE_MAP: Record<string, any> = {
  "icon.png": require("@/assets/images/icon.png"),
};

const AssetImage = ({ path, style, ...props }: ImageProps & { path: any }) => {
  const imageSource = IMAGE_MAP[path];
  return <Image source={imageSource} style={style} {...props} />;
};

export default AssetImage;
