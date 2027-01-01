import { DeliPage } from "@/components/br/page";
import { useState, useEffect, useCallback } from "react";
import { View, ScrollView, Alert, ActivityIndicator } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { useQuery, useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import { BR } from "@/lib/br-theme";
import { BrText, BrButton, DeliCheck, DeliReceipt } from "@/components/br";
import { formatCents } from "@/lib/money";

type PayoutBalanceData = {
  available: number;
  pending: number;
  instantAvailable: number;
  instantPayoutAmount: number;
  instantPayoutFee: number;
  standardPayoutAmount: number;
  standardPayoutFee: number;
  hasInstantPayoutCard: boolean;
  hasBankPayoutAccount: boolean;
  instantPayoutsEnabled: boolean;
  currency: string;
};

type OnboardingStatus = {
  onboarded: boolean;
  payoutsEnabled: boolean;
  chargesEnabled: boolean;
};

// ── Utilities ────────────────────────────────────────────────────

function sanitizeCurrencyAmount(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

function formatCurrency(amount: number): string {
  return formatCents(sanitizeCurrencyAmount(amount));
}

export default function PaymentsScreen() {
  const [isSettingUp, setIsSettingUp] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isOpeningDashboard, setIsOpeningDashboard] = useState(false);
  const [isLoadingBalance, setIsLoadingBalance] = useState(false);
  const [isRequestingPayout, setIsRequestingPayout] = useState(false);
  const [isRequestingStandardPayout, setIsRequestingStandardPayout] =
    useState(false);
  const [balanceData, setBalanceData] = useState<PayoutBalanceData | null>(
    null,
  );

  const connectedAccount = useQuery(api.payments.getMyConnectedAccount);
  const createConnectAccount = useAction(
    api.stripeConnect.createConnectAccount,
  );
  const checkOnboardingStatus = useAction(
    api.stripeConnect.checkOnboardingStatus,
  );
  const createDashboardLink = useAction(api.stripeConnect.createDashboardLink);
  const getPayoutBalance = useAction(api.stripeConnect.getPayoutBalance);
  const requestInstantPayout = useAction(
    api.stripeConnect.requestInstantPayout,
  );
  const requestStandardPayout = useAction(
    api.stripeConnect.requestStandardPayout,
  );

  const showOnboardingStatusAlert = (status: OnboardingStatus) => {
    if (status.onboarded && status.chargesEnabled) {
      Alert.alert(
        "Setup Complete",
        "Your account is ready to accept card payments!",
      );
      return;
    }
    if (status.onboarded) {
      Alert.alert(
        "Almost There",
        "Your account is set up but Stripe is still verifying your details. This usually takes a few minutes.",
      );
      return;
    }
    Alert.alert(
      "Setup Incomplete",
      "You haven't finished setting up your payout account. Tap 'Continue Setup' to complete it.",
    );
  };

  const handleSetupPayouts = async () => {
    setIsSettingUp(true);
    try {
      const result = await createConnectAccount({});
      if (result.url) {
        await WebBrowser.openBrowserAsync(result.url);
        setIsChecking(true);
        let status: OnboardingStatus | null = null;
        try {
          status = await checkOnboardingStatus({});
        } catch {
          /* webhook will update */
        }
        setIsChecking(false);
        if (status) showOnboardingStatusAlert(status);
      }
    } catch (error) {
      Alert.alert(
        "Error",
        error instanceof Error ? error.message : "Failed to start payout setup",
      );
    }
    setIsSettingUp(false);
  };

  const handleCheckStatus = async () => {
    setIsChecking(true);
    let status: OnboardingStatus | null = null;
    try {
      status = await checkOnboardingStatus({});
    } catch (error) {
      Alert.alert(
        "Error",
        error instanceof Error ? error.message : "Failed to check status",
      );
    }
    setIsChecking(false);
    if (status) showOnboardingStatusAlert(status);
  };

  const isReady = connectedAccount?.chargesEnabled;
  const isOnboarded = connectedAccount?.onboardingComplete;
  const isLoading = connectedAccount === undefined;
  const hasNoAccount = connectedAccount === null;

  const fetchBalance = useCallback(async () => {
    if (!isReady) return;
    setIsLoadingBalance(true);
    let payoutBalance: PayoutBalanceData | null = null;
    try {
      payoutBalance = await getPayoutBalance({});
    } catch {
      setBalanceData(null);
    }
    setIsLoadingBalance(false);
    if (!payoutBalance) {
      setBalanceData(null);
      return;
    }
    const instantPayoutAmount = sanitizeCurrencyAmount(
      payoutBalance.instantPayoutAmount,
    );
    setBalanceData({
      available: sanitizeCurrencyAmount(payoutBalance.available),
      pending: sanitizeCurrencyAmount(payoutBalance.pending),
      instantAvailable: sanitizeCurrencyAmount(payoutBalance.instantAvailable),
      instantPayoutAmount,
      instantPayoutFee: sanitizeCurrencyAmount(payoutBalance.instantPayoutFee),
      standardPayoutAmount: sanitizeCurrencyAmount(
        payoutBalance.standardPayoutAmount,
      ),
      standardPayoutFee: sanitizeCurrencyAmount(
        payoutBalance.standardPayoutFee,
      ),
      hasInstantPayoutCard: payoutBalance.hasInstantPayoutCard === true,
      hasBankPayoutAccount: payoutBalance.hasBankPayoutAccount === true,
      instantPayoutsEnabled:
        payoutBalance.instantPayoutsEnabled === true && instantPayoutAmount > 0,
      currency: payoutBalance.currency || "cad",
    });
  }, [isReady, getPayoutBalance]);

  useEffect(() => {
    const id = setTimeout(() => void fetchBalance(), 0);
    return () => clearTimeout(id);
  }, [fetchBalance]);

  const handleInstantPayout = async () => {
    if (!balanceData || balanceData.instantPayoutAmount <= 0) return;
    Alert.alert(
      "Instant Payout",
      `Cash out to your debit card?\n\nBalance: ${formatCurrency(balanceData.instantAvailable)}\nStripe fee: -${formatCurrency(balanceData.instantPayoutFee)}\nYou'll receive: ${formatCurrency(balanceData.instantPayoutAmount)}`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Cash Out",
          onPress: async () => {
            setIsRequestingPayout(true);
            let payoutResult: { amount: number; fee: number } | null = null;
            try {
              payoutResult = await requestInstantPayout({});
            } catch (error) {
              Alert.alert(
                "Payout Failed",
                error instanceof Error
                  ? error.message
                  : "Failed to create instant payout.",
              );
            }
            setIsRequestingPayout(false);
            if (!payoutResult) return;
            const feeMsg =
              payoutResult.fee > 0
                ? ` (Fee: ${formatCurrency(payoutResult.fee)})`
                : "";
            Alert.alert(
              "Payout Sent!",
              `${formatCurrency(payoutResult.amount)} is on its way to your debit card.${feeMsg}`,
            );
            void fetchBalance();
          },
        },
      ],
    );
  };

  const handleStandardPayout = async () => {
    if (
      !balanceData ||
      balanceData.standardPayoutAmount <= 0 ||
      !balanceData.hasBankPayoutAccount
    )
      return;
    Alert.alert(
      "Payout to Bank",
      `Transfer to your bank account?\n\nBalance: ${formatCurrency(balanceData.available)}\nStripe fee: -${formatCurrency(balanceData.standardPayoutFee)}\nYou'll receive: ${formatCurrency(balanceData.standardPayoutAmount)}\n\nFunds typically arrive in 1-2 business days.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Transfer",
          onPress: async () => {
            setIsRequestingStandardPayout(true);
            let payoutResult: { amount: number; fee: number } | null = null;
            try {
              payoutResult = await requestStandardPayout({});
            } catch (error) {
              Alert.alert(
                "Payout Failed",
                error instanceof Error
                  ? error.message
                  : "Failed to create payout.",
              );
            }
            setIsRequestingStandardPayout(false);
            if (!payoutResult) return;
            const feeMsg =
              payoutResult.fee > 0
                ? ` Stripe fee: ${formatCurrency(payoutResult.fee)}.`
                : "";
            Alert.alert(
              "Payout Initiated",
              `${formatCurrency(payoutResult.amount)} will arrive in your bank account in 1-2 business days.${feeMsg}`,
            );
            void fetchBalance();
          },
        },
      ],
    );
  };

  const handleOpenDashboard = async () => {
    setIsOpeningDashboard(true);
    try {
      const result = await createDashboardLink({});
      if (result.url) await WebBrowser.openBrowserAsync(result.url);
    } catch (error) {
      Alert.alert(
        "Error",
        error instanceof Error ? error.message : "Failed to open dashboard",
      );
    }
    setIsOpeningDashboard(false);
  };

  const busy =
    isRequestingPayout || isRequestingStandardPayout || isLoadingBalance;
  return (
    <DeliPage vertical="bottom">
      <ScrollView contentContainerClassName="gap-5 px-6 pb-8">
        {!isReady && <DeliCheck />}
        {isLoading ? (
          <ActivityIndicator color={BR.orange} />
        ) : !isReady ? (
          <View className="gap-5">
            <BrText variant="h2">
              {isOnboarded ? "Verification in progress" : "Get paid by card"}
            </BrText>
            <BrText color={BR.ink2}>
              {isOnboarded
                ? "Stripe is reviewing your details. You can still record cash payments."
                : "Connect a debit card or bank account with Stripe to collect money from friends. Have your ID ready."}
            </BrText>
            {!isOnboarded && (
              <BrButton
                label={hasNoAccount ? "Set up with Stripe" : "Continue setup"}
                onPress={handleSetupPayouts}
                loading={isSettingUp}
                disabled={isChecking}
              />
            )}
            {!hasNoAccount && (
              <BrButton
                label="Check status"
                onPress={handleCheckStatus}
                loading={isChecking}
                variant={isOnboarded ? "primary" : "ghost"}
                disabled={isSettingUp}
              />
            )}
          </View>
        ) : (
          <>
            {isLoadingBalance ? (
              <ActivityIndicator color={BR.orange} />
            ) : balanceData ? (
              <DeliReceipt>
                <View className="items-center gap-2">
                  <BrText variant="eyebrow" color={BR.ink2}>
                    Available · {balanceData.currency.toUpperCase()}
                  </BrText>
                  <BrText variant="h1">
                    {formatCurrency(balanceData.available)}
                  </BrText>
                  {balanceData.pending > 0 && (
                    <BrText>
                      {formatCurrency(balanceData.pending)} pending
                    </BrText>
                  )}
                </View>
              </DeliReceipt>
            ) : (
              <BrText color={BR.coralInk}>Couldn’t load your balance.</BrText>
            )}
            {balanceData?.instantPayoutsEnabled && (
              <BrButton
                label={`Instant payout · ${formatCurrency(balanceData.instantPayoutAmount)}`}
                loading={isRequestingPayout}
                disabled={busy}
                onPress={handleInstantPayout}
              />
            )}
            {balanceData?.hasBankPayoutAccount &&
              balanceData.standardPayoutAmount > 0 && (
                <BrButton
                  label={`Bank transfer · ${formatCurrency(balanceData.standardPayoutAmount)}`}
                  loading={isRequestingStandardPayout}
                  disabled={busy}
                  onPress={handleStandardPayout}
                />
              )}
            {!balanceData && !isLoadingBalance && (
              <BrButton label="Retry balance" onPress={fetchBalance} />
            )}
            <BrButton
              variant="ghost"
              label="Manage Stripe account"
              onPress={handleOpenDashboard}
              loading={isOpeningDashboard}
            />
          </>
        )}
      </ScrollView>
    </DeliPage>
  );
}
