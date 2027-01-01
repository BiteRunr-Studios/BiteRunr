import { DeliHeader, DeliPage } from "@/components/br/page";
import { useState } from "react";
import { Alert, Linking, Pressable, ScrollView, View } from "react-native";
import Constants from "expo-constants";
import Icon from "@/components/common/icon";
import { BrButton, BrText } from "@/components/br";
import { BR } from "@/lib/br-theme";

const questions = [
  [
    "How do I split a bill?",
    "Enter the final total, including tax and tip, and count everyone who ate, including yourself. Share the amounts with your group. To save balances in BiteRunr, sign in first and choose Track who owes me.",
  ],
  [
    "How do I order with friends?",
    "Start a group order, enter a restaurant and invite friends. They can open your link, scan the QR code or enter the code from Join order. Each person adds their food on a separate line.",
  ],
  [
    "What if everyone spent a different amount?",
    "Use a group order. Once everyone has added their food, start pickup and scan the receipt or enter prices by hand. Check each amount before saving.",
  ],
  [
    "How do payments work?",
    "The person who paid can record cash or set up card payments with Stripe. If you pay by card, you’ll see the service fee and total before you pay.",
  ],
  [
    "Where do I find old bills?",
    "History shows saved bills and completed orders. A split you only shared as a message stays in that conversation.",
  ],
] as const;
const email = "biterunr@gmail.com";

export default function Help() {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <DeliPage>
      <DeliHeader title="Help" />
      <ScrollView contentContainerClassName="px-6 pb-10">
        {questions.map(([title, answer]) => (
          <Pressable
            key={title}
            accessibilityRole="button"
            accessibilityState={{ expanded: open === title }}
            onPress={() => setOpen(title === open ? null : title)}
            className="gap-3 border-b py-5"
            style={{ borderBottomColor: BR.line2 }}
          >
            <View className="flex-row items-center gap-3">
              <BrText weight="bold" className="flex-1">
                {title}
              </BrText>
              <Icon
                name={open === title ? "Minus" : "Plus"}
                size={20}
                color={BR.ink}
              />
            </View>
            {title === open && <BrText color={BR.ink2}>{answer}</BrText>}
          </Pressable>
        ))}
        <BrButton
          label="Email support"
          variant="ghost"
          style={{ marginTop: 32 }}
          onPress={() =>
            Linking.openURL(`mailto:${email}?subject=BiteRunr%20Support`).catch(
              () => Alert.alert("Email support", email),
            )
          }
        />
        <BrText variant="meta" className="mt-6 text-center">
          BiteRunr {Constants.expoConfig?.version} · Runr Studios
        </BrText>
      </ScrollView>
    </DeliPage>
  );
}
