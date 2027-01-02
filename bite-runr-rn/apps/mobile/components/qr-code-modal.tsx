import { DeliSheet } from "@/components/br/page";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Share,
  View,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import QRCode from "react-native-qrcode-svg";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import Icon from "@/components/common/icon";
import { BR, BR_FONT } from "@/lib/br-theme";
import { buildInviteUrl, getGuestWebUrl } from "@/lib/invite-links";
import { BrButton, BrIconButton, BrText, DeliReceipt } from "@/components/br";

type QRCodeModalProps = {
  visible: boolean;
  orderId: Id<"orders">;
  orderName: string;
  onClose: () => void;
};

export function QRCodeModal({
  visible,
  orderId,
  orderName,
  onClose,
}: QRCodeModalProps) {
  const [qrSize, setQrSize] = useState(0);
  const invite = useQuery(
    api.orderInvites.getActiveInvite,
    visible ? { orderId } : "skip",
  );
  const createInvite = useMutation(api.orderInvites.createInvite);
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const requested = useRef(false);

  useEffect(() => {
    if (invite !== null || requested.current || failed) return;
    requested.current = true;
    void createInvite({ orderId }).catch(() => {
      requested.current = false;
      setFailed(true);
    });
  }, [createInvite, failed, invite, orderId]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  const hasGuestWebUrl = getGuestWebUrl() !== null;
  const link = invite ? buildInviteUrl(invite.code) : "";

  async function share() {
    if (!invite) return;
    try {
      await Share.share({
        message: `Join my ${orderName} order on BiteRunr.\n${link}\n\nUse code ${invite.code}`,
      });
    } catch {
      Alert.alert(
        "Couldn’t share the link",
        "Try copying the invite code instead.",
      );
    }
  }

  async function copy() {
    if (!invite) return;
    try {
      await Clipboard.setStringAsync(invite.code);
      setCopied(true);
    } catch {
      Alert.alert("Couldn’t copy the code", "Try sharing the link instead.");
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <DeliSheet>
        <View
          className="flex-1 px-6 pt-6"
          style={{ backgroundColor: BR.paper }}
        >
          <View className="flex-row items-center justify-between gap-3">
            <BrText variant="h2" className="flex-1">
              Invite people
            </BrText>
            <BrIconButton
              name="X"
              onPress={onClose}
              accessibilityLabel="Close invite"
            />
          </View>
          <ScrollView contentContainerClassName="grow justify-center gap-6 py-6">
            {invite ? (
              <DeliReceipt>
                <View
                  className="items-center"
                  onLayout={({ nativeEvent }) =>
                    setQrSize(
                      Math.min(292, Math.floor(nativeEvent.layout.width)),
                    )
                  }
                >
                  <BrText variant="h3" className="text-center">
                    Scan to join {orderName}
                  </BrText>
                  {hasGuestWebUrl && (
                    <BrText variant="meta" className="mt-1 text-center">
                      Scan with any phone camera or in BiteRunr
                    </BrText>
                  )}
                  {qrSize > 0 && (
                    <QRCode
                      value={link}
                      size={qrSize}
                      quietZone={qrSize * 0.16}
                      backgroundColor={BR.card}
                      color={BR.ink}
                    />
                  )}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Copy invite code ${invite.code}`}
                    onPress={copy}
                    className="min-h-14 flex-row items-center justify-center gap-3 rounded-xl px-4"
                    style={{ backgroundColor: BR.paper2 }}
                  >
                    <BrText
                      numberOfLines={1}
                      maxFontSizeMultiplier={1.15}
                      style={{
                        fontFamily: BR_FONT.monoBold,
                        fontSize: 21,
                        lineHeight: 28,
                        letterSpacing: 2,
                      }}
                    >
                      {invite.code}
                    </BrText>
                    <Icon
                      name={copied ? "Check" : "Copy"}
                      size={18}
                      color={copied ? BR.mintInk : BR.ink2}
                    />
                  </Pressable>
                  <BrText
                    variant="meta"
                    className="mt-3 text-center"
                    accessibilityLiveRegion="polite"
                  >
                    {copied
                      ? "Code copied"
                      : `Expires ${new Date(invite.expiresAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`}
                  </BrText>
                </View>
              </DeliReceipt>
            ) : failed ? (
              <>
                <BrText color={BR.coralInk} className="text-center">
                  Couldn’t create an invite.
                </BrText>
                <BrButton
                  label="Try again"
                  variant="ghost"
                  onPress={() => setFailed(false)}
                />
              </>
            ) : (
              <ActivityIndicator color={BR.orange} size="large" />
            )}
          </ScrollView>
          {invite && (
            <BrButton
              size="lg"
              label="Share link"
              leftSlot={<Icon name="Share" size={19} color={BR.ink} />}
              onPress={share}
              style={{ marginVertical: 12 }}
            />
          )}
        </View>
      </DeliSheet>
    </Modal>
  );
}
