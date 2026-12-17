import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { resolveNewsImageUrl } from "@/lib/news/media";

type Props = {
  uri: string | null | undefined;
  alt: string;
  variant?: "thumbnail" | "hero" | "body";
  style?: StyleProp<ViewStyle>;
};

export function ArticleImage({ uri, ...props }: Props) {
  const resolved = resolveNewsImageUrl(uri);
  return <ImageFrame key={resolved ?? "missing"} uri={resolved} {...props} />;
}

function ImageFrame({ uri, alt, variant = "body", style }: Props) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const [width, setWidth] = useState(
    Math.min(720, Math.max(1, screenWidth - 40)),
  );
  const [ratio, setRatio] = useState(16 / 10);
  const [loading, setLoading] = useState(Boolean(uri));
  const [failed, setFailed] = useState(false);
  const isThumbnail = variant === "thumbnail";
  return (
    <View
      onLayout={(event) => {
        if (event.nativeEvent.layout.width > 0)
          setWidth(event.nativeEvent.layout.width);
      }}
      style={[
        styles.frame,
        isThumbnail
          ? styles.thumbnail
          : {
              width: "100%",
              height:
                variant === "body"
                  ? Math.min(width / ratio, screenHeight * 0.65)
                  : width / (16 / 10),
            },
        style,
      ]}
    >
      {!uri || failed ? (
        <View
          style={styles.placeholder}
          accessible
          accessibilityLabel={`${alt}. Image unavailable.`}
        >
          <Text style={[styles.brand, isThumbnail && styles.smallBrand]}>
            PIE
          </Text>
          <Text
            style={[styles.brandRadio, isThumbnail && styles.smallBrandRadio]}
          >
            RADIO
          </Text>
          {!isThumbnail && (
            <Text style={styles.unavailable}>Image unavailable</Text>
          )}
        </View>
      ) : (
        <>
          <Image
            source={{ uri }}
            style={StyleSheet.absoluteFill}
            resizeMode={variant === "body" ? "contain" : "cover"}
            accessible
            accessibilityLabel={alt}
            onLoad={(event) => {
              const source = event.nativeEvent.source;
              if (source?.width > 0 && source?.height > 0)
                setRatio(source.width / source.height);
              setLoading(false);
            }}
            onError={() => {
              setLoading(false);
              setFailed(true);
            }}
          />
          {loading && (
            <View style={styles.loader}>
              <ActivityIndicator
                color="#334aff"
                size="small"
                accessibilityLabel="Loading article image"
              />
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: "hidden", borderRadius: 14, backgroundColor: "#f0f2f6" },
  thumbnail: { width: 96, height: 96, borderRadius: 12 },
  placeholder: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 8,
  },
  brand: {
    fontSize: 31,
    fontWeight: "900",
    color: "#334aff",
    letterSpacing: -1,
  },
  brandRadio: {
    fontSize: 13,
    fontWeight: "800",
    color: "#141827",
    letterSpacing: 2,
  },
  smallBrand: { fontSize: 24 },
  smallBrandRadio: { fontSize: 9, letterSpacing: 1.5 },
  unavailable: { marginTop: 14, fontSize: 12, color: "#5d6476" },
  loader: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f0f2f6",
  },
});
