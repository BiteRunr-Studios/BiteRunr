import { Pressable, View } from "react-native";
import { BR, BR_RADIUS } from "@/lib/br-theme";
import { BrText } from "./text";

/** Switch between two or three views of the same content. */
export function BrSegment<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View
      accessibilityRole="tablist"
      className="flex-row p-1"
      style={{ backgroundColor: BR.paper2, borderRadius: BR_RADIUS.md }}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            className="min-h-11 flex-1 items-center justify-center px-3"
            style={{
              backgroundColor: active ? BR.ink : "transparent",
              borderRadius: BR_RADIUS.sm,
            }}
          >
            <BrText weight="bold" color={active ? BR.paper : BR.ink}>
              {option.label}
            </BrText>
          </Pressable>
        );
      })}
    </View>
  );
}
