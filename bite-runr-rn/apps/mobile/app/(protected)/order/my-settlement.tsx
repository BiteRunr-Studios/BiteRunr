import { formatCents } from "@biterunr/shared/money";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";
import {
  Balance,
  BillReceipt,
  BillScreen,
  isPaid,
  AmountRow,
} from "@/components/settlement-layout";
import { useStripe } from "@stripe/stripe-react-native";
import { useQuery, useMutation, useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import Icon from "@/components/common/icon";
import { DeliRule, BrText, BrButton, BrAvatar } from "@/components/br";
import { BR } from "@/lib/br-theme";

// ── Stripe appearance ─────────────────────────────────────────────

const PAYMENT_SHEET_APPEARANCE = {
  shapes: { borderRadius: 12, borderWidth: 1 },
  primaryButton: {
    shapes: { borderRadius: 13, borderWidth: 2 },
    colors: { background: BR.orange, text: BR.ink, border: BR.ink },
  },
  colors: {
    primary: BR.orangeDeep,
    background: BR.paper,
    componentBackground: BR.card,
    componentBorder: "#C79E7F",
    componentDivider: "#E8D4BC",
    primaryText: BR.ink,
    secondaryText: BR.ink2,
    componentText: BR.ink,
    placeholderText: BR.ink3,
  },
};

export default function MySettlement() {
  const { orderId } = useLocalSearchParams<{ orderId: Id<"orders"> }>();
  const [isPaying, setIsPaying] = useState(false);
  const [isRecordingCash, setIsRecordingCash] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const { initPaymentSheet, presentPaymentSheet } = useStripe();

  const settlement = useQuery(
    api.payments.getMySettlementStatus,
    orderId ? { orderId } : "skip",
  );
  const runnerStripeStatus = useQuery(
    api.payments.getRunnerStripeStatus,
    orderId ? { orderId } : "skip",
  );
  const markSettledInPerson = useMutation(api.payments.markSettledInPerson);
  const createPaymentSheetParams = useAction(
    api.stripeConnect.createPaymentSheetParams,
  );

  // Stripe creates a pending record even when the user cancels the sheet.
  const awaitingConfirmation =
    submitted &&
    settlement?.stripePayment?.status !== "failed" &&
    settlement?.stripePayment?.status !== "expired";
  const busy = isPaying || isRecordingCash || awaitingConfirmation;
  const handlePayWithCard = async () => {
    if (!orderId || busy) return;
    setSubmitted(false);
    setIsPaying(true);
    try {
      const sheetParams = await createPaymentSheetParams({
        orderId,
      });
      const { error: initError } = await initPaymentSheet({
        paymentIntentClientSecret: sheetParams.paymentIntentClientSecret,
        customerEphemeralKeySecret: sheetParams.ephemeralKeySecret,
        customerId: sheetParams.customerId,
        merchantDisplayName: "BiteRunr",
        returnURL: "biterunr://stripe-redirect",
        appearance: PAYMENT_SHEET_APPEARANCE,
        applePay: { merchantCountryCode: "CA" },
        googlePay: { merchantCountryCode: "CA", testEnv: __DEV__ },
      });
      if (initError) {
        Alert.alert("Error", initError.message);
        return;
      }
      const { error: presentError } = await presentPaymentSheet();
      if (!presentError) setSubmitted(true);
      else if (presentError.code !== "Canceled") {
        Alert.alert("Payment Failed", presentError.message);
      }
    } catch (error) {
      Alert.alert(
        "Error",
        error instanceof Error ? error.message : "Failed to create payment",
      );
    } finally {
      setIsPaying(false);
    }
  };

  const handleSettleInCash = () => {
    if (!settlement || !orderId || busy) return;
    Alert.alert(
      "Record cash payment?",
      `Confirm that you have paid ${formatCents(settlement.amountOwed)} to ${settlement.creatorFirstName} ${settlement.creatorLastName} in person?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Confirm",
          onPress: async () => {
            setIsRecordingCash(true);
            try {
              await markSettledInPerson({
                orderId,
                orderUserId: settlement.orderUserId,
              });
            } catch (error) {
              Alert.alert(
                "Error",
                error instanceof Error
                  ? error.message
                  : "Failed to mark as settled",
              );
            } finally {
              setIsRecordingCash(false);
            }
          },
        },
      ],
    );
  };

  if (!orderId || !settlement)
    return (
      <BillScreen
        title="Your share"
        loading
        unavailable={!orderId || settlement === null}
      />
    );

  const {
    amountOwed,
    serviceFee,
    totalWithFee,
    settlementStatus,
    stripePayment,
  } = settlement;
  const paid = isPaid(settlementStatus);
  const canPay = !paid && amountOwed > 0;
  const cards = runnerStripeStatus?.acceptsCards ?? false;
  const name =
    `${settlement.creatorFirstName} ${settlement.creatorLastName}`.trim() ||
    "the organizer";
  const pending = canPay && stripePayment?.status === "pending";
  const settledInPerson = settlementStatus === "settled_in_person";
  const retry = () => {
    if (!pending) return void handlePayWithCard();
    Alert.alert(
      "A payment is pending",
      "Check your card first. Only retry if your last payment didn’t go through.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Try again", onPress: handlePayWithCard },
      ],
    );
  };
  return (
    <BillScreen title={settlement.orderName || "Your share"}>
      <BillReceipt>
        <View className="items-center pb-2">
          <BrAvatar name={name} size={56} />
        </View>
        <Balance
          label={canPay ? `You owe ${name}` : `Your share with ${name}`}
          amount={amountOwed}
        >
          {!canPay && (
            <BrText color={BR.mintInk} weight="bold">
              {paid
                ? settledInPerson
                  ? "Paid in cash"
                  : "Payment confirmed"
                : "Nothing owed"}
            </BrText>
          )}
        </Balance>
        {canPay && cards && (
          <View className="gap-2">
            <DeliRule />
            <AmountRow label="Cash · no fee" amount={amountOwed} />
            <AmountRow label="Card fee" amount={serviceFee} />
            <DeliRule />
            <AmountRow label="Card total" amount={totalWithFee} strong />
          </View>
        )}
        {paid && !settledInPerson && stripePayment?.status === "completed" && (
          <View className="gap-2">
            <DeliRule />
            <AmountRow
              label="Card total including fees"
              amount={stripePayment.amount}
              strong
            />
          </View>
        )}
        {canPay && runnerStripeStatus !== undefined && !cards && (
          <BrText color={BR.ink3} className="text-center">
            {name} accepts payments in person.
          </BrText>
        )}
        {pending && !awaitingConfirmation && !isPaying && (
          <BrText className="mt-5" color={BR.orangeDeep}>
            A card payment is pending. Check your card before paying again.
          </BrText>
        )}
      </BillReceipt>
      <View className="gap-3 px-6 pb-3 pt-2">
        {!canPay ? (
          <BrButton
            label="Done"
            size="lg"
            onPress={() => router.dismissTo("/(protected)/(tabs)")}
          />
        ) : awaitingConfirmation ? (
          <BrText
            weight="bold"
            accessibilityLiveRegion="polite"
            className="py-4 text-center"
          >
            Payment submitted. Waiting for confirmation…
          </BrText>
        ) : (
          <>
            {cards && (
              <BrButton
                label={`Pay by card · ${formatCents(totalWithFee)}`}
                onPress={retry}
                size="lg"
                loading={isPaying}
                disabled={isRecordingCash}
                leftSlot={<Icon name="CreditCard" size={19} color={BR.ink} />}
              />
            )}
            <BrButton
              label={`I paid ${formatCents(amountOwed)} in cash`}
              variant={cards ? "ghost" : "primary"}
              size="lg"
              onPress={handleSettleInCash}
              loading={isRecordingCash}
              disabled={isPaying || runnerStripeStatus === undefined}
              leftSlot={<Icon name="Banknote" size={19} color={BR.ink} />}
            />
          </>
        )}
      </View>
    </BillScreen>
  );
}
