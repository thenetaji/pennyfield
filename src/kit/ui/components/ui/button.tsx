import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { ActivityIndicator, StyleSheet } from "react-native";

import { Pressable, type PressableProps } from "./pressable";
import { Text, TextClassContext } from "./text";
import { cn } from "../../lib/utils";
import { glassControl, useTokens, pressOpacity, pressScale } from "@pennyfield/theme";

const buttonVariants = cva(
  "flex-row items-center justify-center gap-2 rounded-[12px]",
  {
    variants: {
      variant: {
        primary: "bg-accent",
        secondary: "bg-fill",
        ghost: "bg-accent-soft",
        destructiveText: "",
        plainText: "",
        barPrimary: "",
        barSecondary: "",
      },
      size: {
        sm: "h-10 min-w-[44px] px-4",
        md: "h-12 px-5",
        lg: "h-14 px-6",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

const buttonTextVariants = cva("", {
  variants: {
    variant: {
      primary: "text-primary-foreground",
      secondary: "text-foreground",
      ghost: "text-accent-text",
      destructiveText: "text-expense",
      plainText: "text-accent-text",
      barPrimary: "text-foreground",
      barSecondary: "text-secondary",
    },
  },
  defaultVariants: { variant: "primary" },
});

type ButtonVariant = NonNullable<
  VariantProps<typeof buttonVariants>["variant"]
>;

type ButtonProps = Omit<PressableProps, "children"> &
  VariantProps<typeof buttonVariants> & {
    loading?: boolean;
    children?: React.ReactNode;
  };

function Button({
  className,
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  children,
  style,
  ...props
}: ButtonProps) {
  const { colors, isDark } = useTokens();
  const isText =
    variant === "destructiveText" ||
    variant === "plainText" ||
    variant === "barPrimary" ||
    variant === "barSecondary";
  const spinner =
    variant === "primary" ? colors.onAccent : colors.textSecondary;
  const inactive = disabled || loading;
  return (
    <TextClassContext.Provider value={buttonTextVariants({ variant })}>
      <Pressable
        role="button"
        accessibilityState={{ disabled: !!inactive, busy: loading }}
        disabled={inactive}
        scale={isText ? 1 : pressScale.row}
        dimTo={isText ? pressOpacity.text : undefined}
        className={cn(
          buttonVariants({ variant, size }),
          disabled && "opacity-40",
          className,
        )}
        style={
          variant === "secondary"
            ? [{ ...glassControl(isDark), borderWidth: StyleSheet.hairlineWidth * 2 }, style]
            : style
        }
        {...props}
      >
        {loading ? <ActivityIndicator size="small" color={spinner} /> : null}
        {typeof children === "string" ? (
          <Text variant={variant === "barSecondary" ? "body" : "headline"}>
            {children}
          </Text>
        ) : (
          children
        )}
      </Pressable>
    </TextClassContext.Provider>
  );
}

export { Button, buttonTextVariants, buttonVariants };
export type { ButtonProps, ButtonVariant };
