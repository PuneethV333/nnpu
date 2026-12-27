import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  Image,
  KeyboardAvoidingView,
  ScrollView,
  type ScrollViewInstance,
  Keyboard,
  Platform,
  ActivityIndicator,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/hooks/useAuth";
import { errorMessage } from "@/src/libs/errorMessage";
import { Redirect } from "expo-router";
import { isAxiosError } from "axios";
import { images } from "@/constants/image";
import { styles } from "$/style/login";

const Login = () => {
  const { login, isAuthenticated, isLoading } = useAuth();
  const [authId, setAuthId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Whether the message describes a problem with the fields themselves, so the
  // rows can be outlined red. Deliberately not derived from `error`'s text: a
  // 429 or a network failure is not the fields' fault, and marking them red
  // would claim it is.
  const [fieldError, setFieldError] = useState(false);
  // Which row the caret is in. Focus is the one piece of state a login form
  // had no visual answer for at all.
  const [focusedField, setFocusedField] = useState<
    "authId" | "password" | null
  >(null);
  const [submitting, setSubmitting] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  // RN 0.88 types `ScrollView` as a function component, so the ref type is the
  // instance interface rather than the component itself — `useRef<ScrollView>`
  // now describes the component and has no `scrollTo`.
  const scrollRef = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    const showEvt =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvt, () =>
      setKeyboardVisible(true),
    );
    const hideSub = Keyboard.addListener(hideEvt, () => {
      setKeyboardVisible(false);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  if (!isLoading && isAuthenticated) {
    return <Redirect href="/(tabs)/home" />;
  }

  const submit = async (id: string, pass: string) => {
    setError(null);
    setFieldError(false);
    if (!id.trim() || !pass) {
      setError("Enter both College ID and password");
      setFieldError(true);
      return;
    }
    setSubmitting(true);
    try {
      await login(id.trim(), pass);
    } catch (err) {
      if (isAxiosError(err)) {
        const status = err.response?.status;
        if (status === 401) {
          // The backend answers 401 for both a wrong authId and a wrong
          // password, and deliberately does not say which. Kept that way here
          // — telling a caller which half was wrong turns the form into a way
          // to enumerate valid College IDs.
          setError("Invalid ID or password.");
          setFieldError(true);
        } else if (status === 429) {
          setError("Too many attempts. Wait a moment and try again.");
        } else if (status === undefined) {
          setError("Couldn't reach the server. Check your connection.");
        } else {
          setError(errorMessage(err, "Couldn't sign in. Try again."));
        }
      } else {
        // A Zod parse failure means the server answered with a shape this
        // build does not understand. Saying "try again" would be misleading.
        setError("Sign-in response was unexpected. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const onSubmit = () => submit(authId, password);

  /**
   * Outline for one field row. Values match the base `inputRow` style, so an
   * inactive row is byte-identical to before.
   *
   * Red outranks blue on purpose: while the user is retyping after a rejected
   * sign-in, an outline that flipped back to blue the instant they tapped in
   * would erase the only marker of what the error was about.
   */
  const inputBorder = (field: "authId" | "password") => ({
    borderColor: fieldError
      ? "#DC2626"
      : focusedField === field
        ? "#2563EB"
        : "#E5E7EB",
    borderWidth: fieldError || focusedField === field ? 1.5 : 1,
  });

  return (
      <View style={styles.bg}>
        {/*
          `ImageBackground` is deprecated in RN 0.88 (it warns on every mount
          and is slated for removal), so the photo is an absolutely positioned
          sibling instead. It must stay FIRST: there is no z-index here, these
          three paint in source order — photo, gradient scrim, then content.
        */}
        <Image
          source={images.homePageBg}
          style={styles.bgImage}
          resizeMode="cover"
        />
        <LinearGradient
          colors={[
            "rgba(15,23,42,0.25)",
            "rgba(15,23,42,0.15)",
            "rgba(15,23,42,0.75)",
          ]}
          locations={[0, 0.4, 1]}
          style={styles.overlay}
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 24}
          style={styles.flex}
        >
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            bounces={false}
            scrollEnabled={keyboardVisible}
          >
            <View style={styles.topSection}>
              <View style={styles.logoBox}>
                <Ionicons name="school" size={36} color="#fff" />
              </View>
              <Text style={styles.title}>NNPU academy</Text>
              <Text style={styles.subtitle}>
                Sign in to manage your college activities
              </Text>
            </View>

            <View style={styles.middleSection}>
              <View style={styles.card}>
                <Text style={styles.label}>College ID</Text>
                <View style={[styles.inputRow, inputBorder("authId")]}>
                  <Ionicons
                    name="person-outline"
                    size={18}
                    color="#9CA3AF"
                    style={styles.inputIcon}
                  />
                  <TextInput
                    value={authId}
                    onChangeText={setAuthId}
                    onFocus={() => setFocusedField("authId")}
                    onBlur={() => setFocusedField(null)}
                    placeholder="Enter your ID"
                    placeholderTextColor="#9CA3AF"
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={styles.input}
                  />
                </View>

                <View style={styles.passwordHeader}>
                  <Text style={styles.label}>Password</Text>
                </View>
                <View style={[styles.inputRow, inputBorder("password")]}>
                  <Ionicons
                    name="lock-closed-outline"
                    size={18}
                    color="#9CA3AF"
                    style={styles.inputIcon}
                  />
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    onFocus={() => setFocusedField("password")}
                    onBlur={() => setFocusedField(null)}
                    placeholder="Enter password"
                    placeholderTextColor="#9CA3AF"
                    secureTextEntry={!showPassword}
                    style={styles.input}
                  />
                  <Pressable
                    onPress={() => setShowPassword((v) => !v)}
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                    hitSlop={8}
                    style={({ pressed }) => (pressed ? styles.iconPressed : null)}
                  >
                    <Ionicons
                      name={showPassword ? "eye-off-outline" : "eye-outline"}
                      size={18}
                      color="#9CA3AF"
                    />
                  </Pressable>
                </View>

                {error ? (
                  <Text
                    style={styles.errorText}
                    accessibilityRole="alert"
                    accessibilityLiveRegion="polite"
                  >
                    {error}
                  </Text>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: submitting, busy: submitting }}
                  style={({ pressed }) => [
                    styles.loginButton,
                    submitting && styles.buttonDisabled,
                    // `activeOpacity` is a TouchableOpacity prop. Pressable
                    // ignores it, so the button had no press feedback at all
                    // even though it read as if it did. `pressed` is the
                    // supported equivalent, and it flips on touch-down rather
                    // than on release, so the acknowledgement lands the instant
                    // the finger goes down rather than when it lifts.
                    pressed && !submitting && styles.loginButtonPressed,
                  ]}
                  onPress={onSubmit}
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <>
                      <Text style={styles.loginButtonText}>Log In</Text>
                      <Ionicons name="arrow-forward" size={18} color="#fff" />
                    </>
                  )}
                </Pressable>
              </View>
            </View>

            <Text style={styles.footerText}>
              © 2026 NNPU College Management System
            </Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
  );
};

export default Login;
