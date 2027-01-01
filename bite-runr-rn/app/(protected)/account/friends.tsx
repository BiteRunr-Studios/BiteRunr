import { DeliPage, DeliSheet } from "@/components/br/page";
import { useUserSearch } from "@/lib/hooks/use-user-search";
import { useState } from "react";
import * as Haptics from "expo-haptics";
import {
  View,
  ScrollView,
  Pressable,
  Alert,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import Icon from "@/components/common/icon";
import {
  BrText,
  BrAvatar,
  BrButton,
  BrInput,
  BrIconButton,
  SandwichRunr,
} from "@/components/br";
import { AnimatedPressable } from "@/components/common/animated-pressable";
import { Skeleton, SkeletonBlock } from "@/components/common/skeleton";
import { BR } from "@/lib/br-theme";
import Animated, { FadeInUp } from "react-native-reanimated";
import type { icons } from "lucide-react-native";

type Tab = "friends" | "requests" | "search";

const SQUAD_COLORS: {
  key: string;
  icon: keyof typeof icons;
  bg: string;
  fg: string;
}[] = [
  { key: "orange", icon: "Flame", bg: BR.orange, fg: BR.ink },
  { key: "lilac", icon: "Briefcase", bg: BR.lilacSoft, fg: BR.lilacInk },
  { key: "mint", icon: "House", bg: BR.mintSoft, fg: BR.mintInk },
  { key: "coral", icon: "Heart", bg: BR.coralSoft, fg: BR.coralInk },
  { key: "yolk", icon: "Star", bg: BR.yolkSoft, fg: BR.ink },
];

// ─── Tab pill ──────────────────────────────────────────────────────
function TabPill({
  label,
  active,
  badge,
  onPress,
}: {
  label: string;
  active: boolean;
  badge?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      className="min-h-11 flex-row items-center gap-1 rounded-xl px-3 active:opacity-70"
      style={{ backgroundColor: active ? BR.ink : BR.paper2 }}
    >
      <BrText variant="meta" weight="bold" color={active ? BR.paper : BR.ink}>
        {label}
      </BrText>
      {!!badge && badge > 0 && (
        <View
          className="min-h-5 min-w-5 items-center justify-center rounded-full px-1"
          style={{ backgroundColor: BR.orange }}
        >
          <BrText variant="mono" weight="bold" color={BR.ink}>
            {badge > 9 ? "9+" : badge}
          </BrText>
        </View>
      )}
    </Pressable>
  );
}

// ─── Create Squad Sheet ────────────────────────────────────────────
function CreateSquadSheet({
  visible,
  onClose,
  friends,
}: {
  visible: boolean;
  onClose: () => void;
  friends: {
    id: Id<"users">;
    firstName: string;
    lastName: string;
    avatarUrl?: string;
  }[];
}) {
  const createSquad = useMutation(api.squads.create);
  const [name, setName] = useState("");
  const [selectedColor, setSelectedColor] = useState("orange");
  const [selectedMembers, setSelectedMembers] = useState<Set<string>>(
    new Set(),
  );
  const [saving, setSaving] = useState(false);

  const colorDef =
    SQUAD_COLORS.find((c) => c.key === selectedColor) ?? SQUAD_COLORS[0];

  const toggleMember = (id: string) => {
    setSelectedMembers((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCreate = async () => {
    if (!name.trim()) {
      Alert.alert("Name required", "Give your squad a name.");
      return;
    }
    setSaving(true);
    try {
      await createSquad({
        name: name.trim(),
        color: selectedColor,
        icon: colorDef.icon,
        memberIds: [...selectedMembers] as Id<"users">[],
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setName("");
      setSelectedColor("orange");
      setSelectedMembers(new Set());
      onClose();
    } catch (e) {
      Alert.alert(
        "Error",
        e instanceof Error ? e.message : "Failed to create squad",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    setName("");
    setSelectedColor("orange");
    setSelectedMembers(new Set());
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="formSheet"
      onRequestClose={handleClose}
    >
      <DeliSheet>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          className="flex-1"
        >
          <View className="flex-1" style={{ backgroundColor: BR.paper }}>
            <View className="flex-row items-center gap-3 px-6 py-5">
              <View
                className="h-11 w-11 items-center justify-center rounded-xl"
                style={{ backgroundColor: colorDef.bg }}
              >
                <Icon name={colorDef.icon} size={20} color={colorDef.fg} />
              </View>
              <BrText className="flex-1" variant="h2">
                New squad
              </BrText>
              <BrIconButton
                name="X"
                accessibilityLabel="Close"
                onPress={handleClose}
              />
            </View>

            <ScrollView
              contentContainerClassName="px-6 pb-10"
              keyboardShouldPersistTaps="handled"
            >
              <BrText variant="eyebrow" className="mb-2">
                Squad name
              </BrText>
              <BrInput
                value={name}
                onChangeText={setName}
                placeholder="Lunch crew"
                accessibilityLabel="Squad name"
              />
              <BrText variant="eyebrow" className="mb-2 mt-6">
                Choose an icon
              </BrText>
              <View className="mb-6 flex-row gap-2.5">
                {SQUAD_COLORS.map((c) => (
                  <Pressable
                    key={c.key}
                    accessibilityRole="radio"
                    accessibilityLabel={c.icon}
                    accessibilityState={{ checked: selectedColor === c.key }}
                    onPress={() => setSelectedColor(c.key)}
                    className="aspect-square flex-1 items-center justify-center rounded-xl border-2"
                    style={{
                      backgroundColor: c.bg,
                      borderColor:
                        selectedColor === c.key ? BR.ink : "transparent",
                    }}
                  >
                    <Icon name={c.icon} size={20} color={c.fg} />
                  </Pressable>
                ))}
              </View>
              <BrText variant="eyebrow" className="mb-2">
                Add friends
              </BrText>
              {friends.length === 0 ? (
                <BrText className="mb-5" variant="meta">
                  Add friends first to include them in a squad.
                </BrText>
              ) : (
                <View className="mb-6 flex-row flex-wrap gap-2">
                  {friends.map((f) => {
                    const selected = selectedMembers.has(f.id);
                    const fullName = `${f.firstName} ${f.lastName}`.trim();
                    return (
                      <Pressable
                        key={f.id}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: selected }}
                        accessibilityLabel={fullName}
                        onPress={() => toggleMember(f.id)}
                        className="min-h-11 max-w-full flex-row items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-3"
                        style={{
                          backgroundColor: selected ? BR.ink : BR.card,
                          borderColor: selected ? BR.ink : BR.line2,
                        }}
                      >
                        <BrAvatar
                          name={fullName}
                          avatarUrl={f.avatarUrl}
                          size={26}
                        />
                        <BrText
                          className="shrink"
                          variant="meta"
                          weight="bold"
                          color={selected ? BR.paper : BR.ink}
                        >
                          {f.firstName}
                        </BrText>
                        {selected && (
                          <Icon name="Check" size={14} color={BR.paper} />
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              )}
              <BrButton
                label="Create squad"
                loading={saving}
                onPress={handleCreate}
                disabled={!selectedMembers.size || !name.trim()}
              />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </DeliSheet>
    </Modal>
  );
}

// ─── Friends tab ───────────────────────────────────────────────────
function FriendsTab({
  onCreateSquad,
  onFindFriends,
}: {
  onCreateSquad: () => void;
  onFindFriends: () => void;
}) {
  const friends = useQuery(api.friends.list);
  const removeFriend = useMutation(api.friends.removeFriend);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const filtered =
    friends?.filter((f) => {
      if (!search) return true;
      const full = `${f.firstName} ${f.lastName}`.toLowerCase();
      return full.includes(search.toLowerCase());
    }) ?? [];

  const handleRemove = (id: Id<"users">, name: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Alert.alert("Remove Friend", `Remove ${name} from your friends?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          setRemovingId(id);
          try {
            await removeFriend({ friendId: id });
          } catch (e) {
            Alert.alert(
              "Error",
              e instanceof Error ? e.message : "Failed to remove friend",
            );
          } finally {
            setRemovingId(null);
          }
        },
      },
    ]);
  };

  if (friends === undefined) {
    return (
      <ScrollView contentContainerClassName="gap-2.5 px-6 pb-8">
        <Skeleton>
          {[1, 2, 3, 4].map((i) => (
            <SkeletonBlock
              key={i}
              width="100%"
              height={68}
              rounded="rounded-2xl"
            />
          ))}
        </Skeleton>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      contentContainerClassName="px-6 pb-8"
      showsVerticalScrollIndicator={false}
    >
      {friends.length > 0 && (
        <Pressable
          onPress={onCreateSquad}
          accessibilityRole="button"
          className="mb-3 flex-row items-center gap-3 rounded-xl p-4 active:opacity-80"
          style={{ backgroundColor: BR.paper2 }}
        >
          <Icon name="Users" size={21} color={BR.orangeDeep} />
          <View className="flex-1 gap-1">
            <BrText weight="bold">New squad</BrText>
            <BrText variant="meta" color={BR.ink2}>
              Save a group to invite everyone in one tap.
            </BrText>
          </View>
          <Icon name="Plus" size={20} color={BR.ink} />
        </Pressable>
      )}
      {friends.length > 3 && (
        <View className="mb-3">
          <BrInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search friends"
            accessibilityLabel="Search friends"
            leftIcon="Search"
            rightIcon={search ? "X" : undefined}
            onRightIconPress={() => setSearch("")}
          />
        </View>
      )}

      {friends.length === 0 ? (
        <View className="items-center gap-3 pt-10">
          <SandwichRunr width={144} />
          <BrText variant="h2">No friends yet</BrText>
          <BrText color={BR.ink2} className="text-center">
            Add friends to invite them on your next run.
          </BrText>
          <BrButton
            label="Find friends"
            onPress={onFindFriends}
            style={{ marginTop: 8 }}
          />
        </View>
      ) : filtered.length === 0 ? (
        <BrText variant="meta" className="pt-8 text-center">
          No friends matching “{search}”
        </BrText>
      ) : (
        <View className="gap-2">
          {filtered.map((friend, i) => {
            const fullName = `${friend.firstName} ${friend.lastName}`;
            return (
              <Animated.View
                key={friend.id}
                entering={FadeInUp.duration(300).delay(Math.min(i, 4) * 30)}
              >
                <AnimatedPressable
                  scale={0.98}
                  onLongPress={() =>
                    handleRemove(
                      friend.id,
                      `${friend.firstName} ${friend.lastName}`,
                    )
                  }
                  className="flex-row items-center gap-3 border-b py-3"
                  style={{ borderColor: BR.line2 }}
                >
                  <BrAvatar
                    name={fullName}
                    avatarUrl={friend.avatarUrl}
                    size={46}
                  />
                  <BrText className="flex-1" weight="bold">
                    {fullName}
                  </BrText>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${fullName}`}
                    onPress={() => handleRemove(friend.id, fullName)}
                    disabled={removingId === friend.id}
                    className="h-11 w-11 items-center justify-center rounded-full"
                    style={{ backgroundColor: BR.paper2 }}
                  >
                    {removingId === friend.id ? (
                      <ActivityIndicator size="small" color={BR.ink3} />
                    ) : (
                      <Icon name="X" size={16} color={BR.ink} />
                    )}
                  </Pressable>
                </AnimatedPressable>
              </Animated.View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

// ─── Requests tab ──────────────────────────────────────────────────
function RequestsTab() {
  const requests = useQuery(api.friends.listPendingRequests);
  const sentRequests = useQuery(api.friends.listSentRequests);
  const acceptRequest = useMutation(api.friends.acceptRequest);
  const rejectRequest = useMutation(api.friends.rejectRequest);
  const cancelRequest = useMutation(api.friends.cancelRequest);
  const [processing, setProcessing] = useState<{
    id: string;
    action: "accept" | "reject" | "cancel";
  } | null>(null);

  const handleAccept = async (id: Id<"friendRequests">) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setProcessing({ id, action: "accept" });
    try {
      await acceptRequest({ requestId: id });
    } catch (e) {
      Alert.alert("Error", e instanceof Error ? e.message : "Failed to accept");
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async (id: Id<"friendRequests">) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setProcessing({ id, action: "reject" });
    try {
      await rejectRequest({ requestId: id });
    } catch (e) {
      Alert.alert(
        "Error",
        e instanceof Error ? e.message : "Failed to decline",
      );
    } finally {
      setProcessing(null);
    }
  };

  const handleCancel = (id: Id<"friendRequests">, name: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Alert.alert("Cancel Request", `Cancel your friend request to ${name}?`, [
      { text: "Keep", style: "cancel" },
      {
        text: "Cancel Request",
        style: "destructive",
        onPress: async () => {
          setProcessing({ id, action: "cancel" });
          try {
            await cancelRequest({ requestId: id });
          } catch (e) {
            Alert.alert(
              "Error",
              e instanceof Error ? e.message : "Failed to cancel request",
            );
          } finally {
            setProcessing(null);
          }
        },
      },
    ]);
  };

  if (requests === undefined || sentRequests === undefined) {
    return (
      <ScrollView contentContainerClassName="gap-2.5 px-6 pb-8">
        <Skeleton>
          {[1, 2].map((i) => (
            <SkeletonBlock
              key={i}
              width="100%"
              height={100}
              rounded="rounded-2xl"
            />
          ))}
        </Skeleton>
      </ScrollView>
    );
  }

  if (requests.length === 0 && sentRequests.length === 0) {
    return (
      <View className="items-center gap-3 px-6 pt-12">
        <Icon name="Bell" size={32} color={BR.orangeDeep} />
        <BrText variant="h2" className="text-center">
          No pending requests
        </BrText>
        <BrText color={BR.ink2} className="text-center">
          Friend requests you send or receive will appear here.
        </BrText>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerClassName="px-6 pb-8"
      showsVerticalScrollIndicator={false}
    >
      {requests.length > 0 && (
        <BrText variant="eyebrow" className="mb-2">
          {requests.length} received
        </BrText>
      )}
      <View>
        {requests.map((req, i) => {
          if (!req.sender) return null;
          const fullName = `${req.sender.firstName} ${req.sender.lastName}`;
          const isAccepting =
            processing?.id === req.id && processing.action === "accept";
          const isRejecting =
            processing?.id === req.id && processing.action === "reject";
          const isProcessing = isAccepting || isRejecting;
          return (
            <Animated.View
              key={req.id}
              entering={FadeInUp.duration(300).delay(Math.min(i, 4) * 30)}
            >
              <View className="border-b py-3" style={{ borderColor: BR.line2 }}>
                <View className="flex-row items-center gap-3">
                  <BrAvatar
                    name={fullName}
                    avatarUrl={req.sender.avatarUrl}
                    size={46}
                  />
                  <BrText className="flex-1" weight="bold">
                    {fullName}
                  </BrText>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Decline request from ${fullName}`}
                    disabled={isProcessing}
                    onPress={() => handleReject(req.id)}
                    className="h-11 w-11 items-center justify-center rounded-full"
                    style={{ backgroundColor: BR.paper2 }}
                  >
                    {isRejecting ? (
                      <ActivityIndicator color={BR.ink} />
                    ) : (
                      <Icon name="X" size={19} color={BR.ink} />
                    )}
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Accept request from ${fullName}`}
                    disabled={isProcessing}
                    onPress={() => handleAccept(req.id)}
                    className="h-11 w-11 items-center justify-center rounded-full border-2"
                    style={{ backgroundColor: BR.orange, borderColor: BR.ink }}
                  >
                    {isAccepting ? (
                      <ActivityIndicator color={BR.ink} />
                    ) : (
                      <Icon name="Check" size={19} color={BR.ink} />
                    )}
                  </Pressable>
                </View>
              </View>
            </Animated.View>
          );
        })}
      </View>

      {/* Sent requests */}
      {sentRequests.length > 0 && (
        <>
          <BrText
            variant="eyebrow"
            className={requests.length ? "mt-6 mb-2" : "mb-2"}
          >
            {sentRequests.length} sent
          </BrText>
          <View>
            {sentRequests.map((req, i) => {
              if (!req.receiver) return null;
              const fullName = `${req.receiver.firstName} ${req.receiver.lastName}`;
              const isCancelling =
                processing?.id === req.id && processing.action === "cancel";
              return (
                <Animated.View
                  key={req.id}
                  entering={FadeInUp.duration(300).delay(Math.min(i, 4) * 30)}
                >
                  <View
                    className="flex-row items-center gap-3 border-b py-3"
                    style={{ borderColor: BR.line2 }}
                  >
                    <BrAvatar
                      name={fullName}
                      avatarUrl={req.receiver.avatarUrl}
                      size={46}
                    />
                    <View className="flex-1">
                      <BrText weight="bold">{fullName}</BrText>
                      <BrText variant="meta">Pending</BrText>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Cancel request to ${fullName}`}
                      onPress={() => handleCancel(req.id, fullName)}
                      disabled={isCancelling}
                      className="h-11 w-11 items-center justify-center rounded-full"
                      style={{ backgroundColor: BR.paper2 }}
                    >
                      {isCancelling ? (
                        <ActivityIndicator size="small" color={BR.ink3} />
                      ) : (
                        <Icon name="X" size={16} color={BR.ink} />
                      )}
                    </Pressable>
                  </View>
                </Animated.View>
              );
            })}
          </View>
        </>
      )}
    </ScrollView>
  );
}

// ─── Search users tab ──────────────────────────────────────────────
function SearchTab() {
  const [query, setQuery] = useState("");
  const searchResults = useUserSearch(query);
  const sendRequest = useMutation(api.friends.sendRequest);
  const [sendingTo, setSendingTo] = useState<string | null>(null);

  const handleAdd = async (userId: Id<"users">, name: string) => {
    setSendingTo(userId);
    try {
      await sendRequest({ receiverId: userId });
      Alert.alert("Request Sent", `Friend request sent to ${name}`);
    } catch (e) {
      Alert.alert(
        "Error",
        e instanceof Error ? e.message : "Failed to send request",
      );
    } finally {
      setSendingTo(null);
    }
  };

  const isSearching = query.trim().length >= 2 && searchResults === undefined;

  return (
    <View className="flex-1 px-6">
      <View className="mb-4">
        <BrInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search by name or email"
          accessibilityLabel="Search by name or email"
          autoCapitalize="none"
          autoCorrect={false}
          leftIcon="Search"
          rightIcon={query ? "X" : undefined}
          onRightIconPress={() => setQuery("")}
        />
      </View>

      {query.trim().length < 2 && (
        <BrText variant="meta">Enter at least 2 characters to search.</BrText>
      )}

      {isSearching && (
        <Skeleton>
          <View className="gap-2.5">
            {[1, 2, 3].map((i) => (
              <SkeletonBlock
                key={i}
                width="100%"
                height={68}
                rounded="rounded-2xl"
              />
            ))}
          </View>
        </Skeleton>
      )}

      {query.trim().length >= 2 &&
        searchResults &&
        searchResults.length === 0 && (
          <View className="items-center gap-2 pt-10">
            <BrText variant="h2">No users found</BrText>
            <BrText color={BR.ink2}>Try a different name or email.</BrText>
          </View>
        )}

      {searchResults && searchResults.length > 0 && (
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-2 pb-8"
        >
          {searchResults.map((user, i) => {
            const fullName = `${user.firstName} ${user.lastName}`;
            return (
              <Animated.View
                key={user.id}
                entering={FadeInUp.duration(250).delay(Math.min(i, 4) * 30)}
              >
                <View
                  className="flex-row items-center gap-3 border-b py-3"
                  style={{ borderColor: BR.line2 }}
                >
                  <BrAvatar
                    name={fullName}
                    avatarUrl={user.avatarUrl}
                    size={46}
                  />
                  <View className="flex-1">
                    <BrText weight="bold">{fullName}</BrText>
                    <BrText variant="meta" numberOfLines={1}>
                      {user.email}
                    </BrText>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Add ${fullName}`}
                    onPress={() => handleAdd(user.id, fullName)}
                    disabled={sendingTo === user.id}
                    className="min-h-11 flex-row items-center gap-1.5 rounded-xl px-3 active:opacity-80"
                    style={{ backgroundColor: BR.ink }}
                  >
                    {sendingTo === user.id ? (
                      <ActivityIndicator size="small" color={BR.paper} />
                    ) : (
                      <>
                        <Icon name="UserPlus" size={15} color={BR.paper} />
                        <BrText weight="bold" color={BR.paper}>
                          Add
                        </BrText>
                      </>
                    )}
                  </Pressable>
                </View>
              </Animated.View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

// ─── Root screen ───────────────────────────────────────────────────
export default function FriendsScreen() {
  const { tab } = useLocalSearchParams<{ tab?: Tab }>();
  const [activeTab, setActiveTab] = useState<Tab>(tab ?? "friends");
  const [showCreateSquad, setShowCreateSquad] = useState(false);

  const pendingCount = useQuery(api.friends.pendingRequestCount) ?? 0;
  const friends = useQuery(api.friends.list) ?? [];

  return (
    <DeliPage vertical="bottom">
      {/* Tab row */}
      <View className="px-6 pb-3.5">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-2"
        >
          <TabPill
            label={`Friends · ${friends.length}`}
            active={activeTab === "friends"}
            onPress={() => setActiveTab("friends")}
          />
          <TabPill
            label="Requests"
            active={activeTab === "requests"}
            badge={pendingCount}
            onPress={() => setActiveTab("requests")}
          />
          <TabPill
            label="Find people"
            active={activeTab === "search"}
            onPress={() => setActiveTab("search")}
          />
        </ScrollView>
      </View>

      {/* Content */}
      <View className="flex-1">
        {activeTab === "friends" && (
          <FriendsTab
            onFindFriends={() => setActiveTab("search")}
            onCreateSquad={() => setShowCreateSquad(true)}
          />
        )}
        {activeTab === "requests" && <RequestsTab />}
        {activeTab === "search" && <SearchTab />}
      </View>

      {showCreateSquad && (
        <CreateSquadSheet
          visible
          onClose={() => setShowCreateSquad(false)}
          friends={friends}
        />
      )}
    </DeliPage>
  );
}
