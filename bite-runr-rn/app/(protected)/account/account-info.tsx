import { DeliPage } from "@/components/br/page";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { useState, useEffect } from "react";
import {
  View,
  ScrollView,
  Pressable,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { router } from "expo-router";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import * as ImagePicker from "expo-image-picker";
import type { Id } from "@/convex/_generated/dataModel";
import Icon from "@/components/common/icon";
import { BrAvatar, BrButton, BrInput, BrText } from "@/components/br";
import { BR } from "@/lib/br-theme";
import { authClient } from "@/lib/auth-client";
import Animated, { FadeInUp } from "react-native-reanimated";

export default function AccountInfoScreen() {
  const user = useQuery(api.users.getCurrentUser);
  const deleteEligibility = useQuery(api.accountDeletion.canDeleteAccount);
  const updateProfile = useMutation(api.users.updateProfile);
  const generateUploadUrl = useMutation(api.users.generateAvatarUploadUrl);
  const updateAvatar = useMutation(api.users.updateAvatar);
  const removeAvatar = useMutation(api.users.removeAvatar);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const [isDeleting, setIsDeleting] = useState(false);

  const savedFirstName = user?.firstName ?? "";
  const savedLastName = user?.lastName ?? "";
  useEffect(() => {
    setFirstName(savedFirstName);
    setLastName(savedLastName);
  }, [savedFirstName, savedLastName]);
  const hasChanges =
    firstName.trim() !== savedFirstName || lastName.trim() !== savedLastName;

  const handleSave = async () => {
    if (!firstName.trim()) {
      Alert.alert("Error", "First name is required");
      return;
    }
    setIsSaving(true);
    try {
      await updateProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
      });
      router.back();
    } catch (error) {
      Alert.alert(
        "Error",
        error instanceof Error ? error.message : "Failed to update profile",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const pickImage = async () => {
    const permissionResult =
      await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permissionResult.granted) {
      Alert.alert(
        "Permission Required",
        "Please allow access to your photo library.",
      );
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      await uploadAvatar(result.assets[0]);
    }
  };

  const uploadAvatar = async (asset: ImagePicker.ImagePickerAsset) => {
    setIsUploadingAvatar(true);
    try {
      const image = ImageManipulator.manipulate(asset.uri);
      if (Math.max(asset.width, asset.height) > 320) {
        image.resize(
          asset.width >= asset.height ? { width: 320 } : { height: 320 },
        );
      }
      const [uploadUrl, resized] = await Promise.all([
        generateUploadUrl(),
        image
          .renderAsync()
          .then((result) =>
            result.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 }),
          ),
      ]);
      const response = await fetch(resized.uri);
      const blob = await response.blob();
      const uploadResponse = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": blob.type || "image/jpeg" },
        body: blob,
      });
      if (!uploadResponse.ok) throw new Error("Failed to upload image");
      const { storageId } = await uploadResponse.json();
      if (!storageId) throw new Error("Invalid upload response");
      await updateAvatar({ storageId: storageId as Id<"_storage"> });
      Alert.alert("Done", "Your photo has been updated.");
    } catch (error) {
      Alert.alert(
        "Error",
        error instanceof Error ? error.message : "Failed to upload photo",
      );
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = () => {
    Alert.alert("Remove photo", "Are you sure?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          setIsUploadingAvatar(true);
          try {
            await removeAvatar();
          } catch (error) {
            Alert.alert(
              "Error",
              error instanceof Error ? error.message : "Failed to remove photo",
            );
          } finally {
            setIsUploadingAvatar(false);
          }
        },
      },
    ]);
  };

  const isDeleteEligibilityLoading = deleteEligibility === undefined;

  const performDeleteAccount = async () => {
    if (isDeleteEligibilityLoading) {
      return;
    }
    if (!deleteEligibility.allowed) {
      Alert.alert(
        "Cannot delete account",
        deleteEligibility.reason ?? "Your account cannot be deleted right now.",
      );
      return;
    }

    setIsDeleting(true);
    try {
      const result = await authClient.deleteUser();
      if (result.error) {
        const message = result.error.message ?? "Failed to delete account";
        if (
          message.toLowerCase().includes("session") ||
          message.toLowerCase().includes("expired")
        ) {
          Alert.alert(
            "Sign in required",
            "For security, sign out and sign back in, then try deleting your account again.",
          );
        } else {
          Alert.alert("Error", message);
        }
        return;
      }
      router.replace("/(auth)/sign-in");
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Failed to delete account";
      if (
        message.toLowerCase().includes("session") ||
        message.toLowerCase().includes("expired")
      ) {
        Alert.alert(
          "Sign in required",
          "For security, sign out and sign back in, then try deleting your account again.",
        );
      } else {
        Alert.alert("Error", message);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeleteAccount = () => {
    if (isDeleteEligibilityLoading) {
      return;
    }
    if (!deleteEligibility.allowed) {
      Alert.alert(
        "Cannot delete account",
        deleteEligibility.reason ?? "Your account cannot be deleted right now.",
      );
      return;
    }

    Alert.alert(
      "Delete account",
      "This permanently deletes your account and profile data. Orders you shared with others may keep history without your name. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete account",
          style: "destructive",
          onPress: performDeleteAccount,
        },
      ],
    );
  };

  const showAvatarOptions = () => {
    const options = [
      { text: "Change photo", onPress: pickImage },
      {
        text: "Remove photo",
        onPress: handleRemoveAvatar,
        style: "destructive" as const,
      },
      { text: "Cancel", style: "cancel" as const },
    ];
    Alert.alert("Profile photo", "What would you like to do?", options);
  };

  const fullName =
    [firstName, lastName].filter(Boolean).join(" ") || user?.email || "U";
  const isLoading = user === undefined;

  return (
    <DeliPage vertical="bottom">
      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={BR.orange} />
        </View>
      ) : !user ? (
        <View className="flex-1 items-center justify-center">
          <BrText variant="h3">Not signed in</BrText>
        </View>
      ) : (
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          className="flex-1"
        >
          <ScrollView
            className="flex-1"
            contentContainerClassName="px-6 pb-12"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Avatar hero */}
            <Animated.View
              entering={FadeInUp.duration(300)}
              className="mb-4 items-center py-5"
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Change photo"
                onPress={user.avatarUrl ? showAvatarOptions : pickImage}
                disabled={isUploadingAvatar}
                className="items-center"
              >
                <View className="relative">
                  <BrAvatar
                    name={fullName}
                    avatarUrl={user.avatarUrl}
                    size={100}
                    ring={BR.ink}
                  />
                  <View
                    className="absolute right-0 bottom-0 h-8 w-8 items-center justify-center rounded-full border-[2.5px]"
                    style={{ borderColor: BR.ink, backgroundColor: BR.orange }}
                  >
                    {isUploadingAvatar ? (
                      <ActivityIndicator size="small" color={BR.ink} />
                    ) : (
                      <Icon name="Camera" size={16} color={BR.ink} />
                    )}
                  </View>
                </View>
                <BrText
                  className="mt-3"
                  variant="eyebrow"
                  color={BR.orangeDeep}
                >
                  Change photo
                </BrText>
              </Pressable>
            </Animated.View>

            {/* Name fields */}
            <Animated.View
              entering={FadeInUp.duration(300).delay(30)}
              className="gap-4"
            >
              <View>
                <BrText variant="label" className="mb-2">
                  First name
                </BrText>
                <BrInput
                  value={firstName}
                  onChangeText={setFirstName}
                  accessibilityLabel="First name"
                  placeholder="First name"
                  leftIcon="IdCard"
                  autoCapitalize="words"
                  returnKeyType="next"
                />
              </View>
              <View>
                <BrText variant="label" className="mb-2">
                  Last name
                </BrText>
                <BrInput
                  value={lastName}
                  onChangeText={setLastName}
                  accessibilityLabel="Last name"
                  placeholder="Last name"
                  leftIcon="IdCard"
                  autoCapitalize="words"
                  returnKeyType="done"
                  onSubmitEditing={handleSave}
                />
              </View>
            </Animated.View>

            {/* Email (locked) */}
            <Animated.View
              entering={FadeInUp.duration(300).delay(25)}
              className="mt-5"
            >
              <BrText variant="label" className="mb-2">
                Email
              </BrText>
              <View
                className="min-h-[54px] flex-row items-center gap-3 rounded-xl px-4"
                style={{ backgroundColor: BR.paper2 }}
              >
                <Icon name="Mail" size={18} color={BR.ink2} />
                <BrText
                  color={BR.ink2}
                  className="flex-1"
                  numberOfLines={1}
                  accessibilityLabel={`Email ${user.email}, locked`}
                >
                  {user.email}
                </BrText>
                <Icon name="Lock" size={16} color={BR.ink2} />
              </View>
            </Animated.View>

            <BrButton
              label="Save changes"
              size="lg"
              onPress={handleSave}
              disabled={!hasChanges || isUploadingAvatar}
              loading={isSaving}
              style={{ marginTop: 24 }}
            />
            <Pressable
              onPress={handleDeleteAccount}
              accessibilityRole="button"
              disabled={isDeleting || isDeleteEligibilityLoading}
              className="mt-8 min-h-12 items-center justify-center active:opacity-60"
            >
              {isDeleting ? (
                <ActivityIndicator color={BR.coralInk} />
              ) : (
                <BrText color={BR.coralInk} weight="semibold">
                  Delete account
                </BrText>
              )}
            </Pressable>
            {deleteEligibility && !deleteEligibility.allowed && (
              <BrText className="text-center" variant="meta">
                {deleteEligibility.reason}
              </BrText>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </DeliPage>
  );
}
