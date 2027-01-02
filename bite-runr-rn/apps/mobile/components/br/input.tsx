import { forwardRef, useState } from "react";
import { View, TextInput, type TextInputProps, Pressable } from "react-native";
import { BR, BR_FONT_STYLE } from "@/lib/br-theme";
import Icon, { type IconName } from "@/components/common/icon";
import { BrText } from "./text";

interface BrInputProps extends Omit<TextInputProps, "placeholderTextColor"> {
  leftIcon?: IconName;
  rightIcon?: IconName;
  onRightIconPress?: () => void;
  errorMessage?: string | null;
}

export const BrInput = forwardRef<TextInput, BrInputProps>(function BrInput(
  {
    leftIcon,
    rightIcon,
    onRightIconPress,
    errorMessage,
    style,
    onFocus,
    onBlur,
    ...rest
  },
  ref,
) {
  const [focused, setFocused] = useState(false);
  const hasError = Boolean(errorMessage);
  return (
    <View>
      <View
        className="min-h-[54px] flex-row items-center gap-3 rounded-2xl px-4"
        style={{
          backgroundColor: BR.card,
          borderColor: hasError ? BR.coralInk : focused ? BR.orange : BR.line2,
          borderWidth: 1.5,
        }}
      >
        {leftIcon ? <Icon name={leftIcon} size={18} color={BR.ink2} /> : null}
        <TextInput
          ref={ref}
          selectionColor={BR.orange}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          placeholderTextColor={BR.ink3}
          className="flex-1 self-stretch py-0"
          style={[
            BR_FONT_STYLE.displayMedium,
            {
              fontSize: 16,
              lineHeight: 22,
              color: BR.ink,
              letterSpacing: 0,
              paddingVertical: 0,
              includeFontPadding: false,
              textAlignVertical: "center",
            },
            style,
          ]}
          {...rest}
        />
        {rightIcon ? (
          onRightIconPress ? (
            <Pressable onPress={onRightIconPress} hitSlop={8}>
              <Icon name={rightIcon} size={20} color={BR.ink2} />
            </Pressable>
          ) : (
            <Icon name={rightIcon} size={20} color={BR.ink2} />
          )
        ) : null}
      </View>
      {hasError ? (
        <View className="flex-row items-center gap-1 mt-1.5 px-1">
          <Icon name="CircleAlert" size={14} color={BR.coral} />
          <BrText className="text-xs font-medium text-[#B82340]">
            {errorMessage}
          </BrText>
        </View>
      ) : null}
    </View>
  );
});
