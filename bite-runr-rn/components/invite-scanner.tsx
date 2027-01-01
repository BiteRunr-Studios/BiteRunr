import { useRef, useState } from "react";
import { ActivityIndicator, Linking, Platform, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { isDevice } from "expo-device";
import { inviteCodeFrom } from "@/lib/run-flow";
import { BrButton, BrText } from "@/components/br";
import { BR } from "@/lib/br-theme";

export function InviteScanner({
  onScan,
  onEnterCode,
}: {
  onScan: (code: string) => void;
  onEnterCode: () => void;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const [unavailable, setUnavailable] = useState(
    Platform.OS === "ios" && !isDevice,
  );
  const [invalid, setInvalid] = useState(false);
  const scanned = useRef(false);
  return (
    <View className="gap-5">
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
          <BrText color={BR.ink2}>
            Fit the BiteRunr QR code inside the frame.
          </BrText>
          <View
            className="aspect-square w-full max-w-[380px] self-center overflow-hidden rounded-xl border-2"
            style={{ borderColor: BR.ink, backgroundColor: BR.ink }}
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
          {invalid && (
            <BrText color={BR.coralInk}>
              That QR code isn’t a BiteRunr invite.
            </BrText>
          )}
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
