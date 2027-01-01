import { useRef, useState } from "react";
import { ActivityIndicator, Linking, Platform, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { isDevice } from "expo-device";
import { inviteCodeFrom } from "@/lib/run-flow";
import { BrButton, BrText } from "@/components/br";
import { BR } from "@/lib/br-theme";
import { useDeliLayout } from "@/lib/hooks/use-deli-layout";

// Height of everything around the camera: back button, title, hint and button.
const CHROME = 290;

export function InviteScanner({
  onScan,
  onEnterCode,
}: {
  onScan: (code: string) => void;
  onEnterCode: () => void;
}) {
  const { height, fontScale } = useDeliLayout();
  const [width, setWidth] = useState(0);
  // Yoga ignores max-width when it derives a height from aspect-square, so set
  // both sides. Fit the whole screen without scrolling where possible.
  const size = Math.min(
    width,
    Math.max(200, Math.min(380, height - CHROME * fontScale)),
  );
  const [permission, requestPermission] = useCameraPermissions();
  const [unavailable, setUnavailable] = useState(
    Platform.OS === "ios" && !isDevice,
  );
  const [invalid, setInvalid] = useState(false);
  const scanned = useRef(false);
  return (
    <View
      className="gap-5"
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
    >
      {unavailable ? (
        <BrText color={BR.ink2}>
          The camera is unavailable. Enter the code from your invite instead.
        </BrText>
      ) : !permission ? (
        <ActivityIndicator color={BR.orange} />
      ) : !permission.granted ? (
        <>
          <BrText color={BR.ink2}>
            Allow camera access to scan a BiteRunr QR code.
          </BrText>
          <BrButton
            label={permission.canAskAgain ? "Allow camera" : "Open settings"}
            onPress={() =>
              permission.canAskAgain
                ? requestPermission()
                : Linking.openSettings()
            }
          />
        </>
      ) : (
        <>
          <BrText
            color={invalid ? BR.coralInk : BR.ink2}
            accessibilityLiveRegion="polite"
          >
            {invalid
              ? "That QR code isn’t a BiteRunr invite."
              : "Fit the BiteRunr QR code inside the frame."}
          </BrText>
          <View
            className="self-center overflow-hidden rounded-xl border-2"
            style={{
              width: size,
              height: size,
              borderColor: BR.ink,
              backgroundColor: BR.ink,
            }}
          >
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onMountError={() => setUnavailable(true)}
              onBarcodeScanned={({ data }) => {
                if (scanned.current) return;
                const code = inviteCodeFrom(data ?? "");
                if (!code) {
                  setInvalid(true);
                  return;
                }
                scanned.current = true;
                setInvalid(false);
                onScan(code);
              }}
            />
          </View>
        </>
      )}
      <BrButton
        label="Enter code instead"
        variant="ghost"
        onPress={onEnterCode}
      />
    </View>
  );
}
