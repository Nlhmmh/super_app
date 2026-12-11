import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import React, { memo, useMemo } from "react";
import { ScrollView, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import PressedButton from "@/components/PressedButton";

type Block =
  | { type: "heading"; level: number; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "quote"; text: string }
  | { type: "hr" }
  | { type: "code"; language: string; code: string };

function parseMarkdown(input: string): Block[] {
  const lines = input.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith("```")) {
      const language = line.trim().slice(3).trim();
      i += 1;
      const codeLines: string[] = [];
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: "code", language, code: codeLines.join("\n") });
      continue;
    }
    if (/^\s*---+\s*$/.test(line)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }
    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, text: heading[2] });
      i += 1;
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ""));
        i += 1;
      }
      blocks.push({ type: "quote", text: quoteLines.join("\n") });
      continue;
    }
    const listMatch = line.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
    if (listMatch) {
      const ordered = /\d+\./.test(listMatch[2]);
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
        if (!m) break;
        const isOrdered = /\d+\./.test(m[2]);
        if (isOrdered !== ordered) break;
        items.push(m[3]);
        i += 1;
      }
      blocks.push({ type: "list", ordered, items });
      continue;
    }
    if (!line.trim()) {
      i += 1;
      continue;
    }
    const para: string[] = [line];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith("```") &&
      !/^(#{1,3})\s+/.test(lines[i]) &&
      !/^\s*>\s?/.test(lines[i]) &&
      !/^(\s*)([-*]|\d+\.)\s+/.test(lines[i]) &&
      !/^\s*---+\s*$/.test(lines[i])
    ) {
      para.push(lines[i]);
      i += 1;
    }
    blocks.push({ type: "paragraph", text: para.join("\n") });
  }
  return blocks;
}

function renderInline(text: string, color: string, linkColor: string) {
  // Simple inline rendering: bold, italic, inline code. No HTML execution.
  const parts: React.ReactNode[] = [];
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|\[[^\]]+\]\((https?:\/\/[^)\s]+)\))/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) {
      parts.push(<ThemedText key={key++} style={{ color }}>{text.slice(last, match.index)}</ThemedText>);
    }
    const token = match[0];
    if (token.startsWith("`")) {
      parts.push(
        <ThemedText key={key++} style={{ fontFamily: "monospace", color, opacity: 0.95 }}>
          {token.slice(1, -1)}
        </ThemedText>,
      );
    } else if (token.startsWith("**")) {
      parts.push(
        <ThemedText key={key++} bold style={{ color }}>
          {token.slice(2, -2)}
        </ThemedText>,
      );
    } else if (token.startsWith("*")) {
      parts.push(
        <ThemedText key={key++} style={{ color, fontStyle: "italic" }}>
          {token.slice(1, -1)}
        </ThemedText>,
      );
    } else {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
      if (linkMatch) {
        parts.push(
          <ThemedText key={key++} style={{ color: linkColor, textDecorationLine: "underline" }}>
            {linkMatch[1]}
          </ThemedText>,
        );
      } else {
        parts.push(<ThemedText key={key++} style={{ color }}>{token}</ThemedText>);
      }
    }
    last = match.index + token.length;
  }
  if (last < text.length) {
    parts.push(<ThemedText key={key++} style={{ color }}>{text.slice(last)}</ThemedText>);
  }
  return parts.length ? parts : [<ThemedText key="empty" style={{ color }}>{text}</ThemedText>];
}

function CodeBlock({ code, language }: { code: string; language: string }) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: theme.outlineVariant,
        borderRadius: 14,
        overflow: "hidden",
        backgroundColor: theme.surface,
      }}
    >
      <View
        style={{
          paddingHorizontal: 12,
          paddingVertical: 10,
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          borderBottomWidth: 1,
          borderBottomColor: theme.outlineVariant,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        <ThemedText style={{ opacity: 0.75, fontSize: 12 }}>
          {language || "code"}
        </ThemedText>
        <PressedButton
          accessibilityRole="button"
          accessibilityLabel="Copy code"
          onPress={() => void Clipboard.setStringAsync(code)}
          style={{ minHeight: 32, paddingHorizontal: 10, justifyContent: "center" }}
        >
          <ThemedText style={{ fontSize: 12, color: theme.primary }}>Copy</ThemedText>
        </PressedButton>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <ThemedText
          selectable
          style={{
            padding: 12,
            fontFamily: "monospace",
            fontSize: 13,
            lineHeight: 20,
            color: theme.onSurface,
          }}
        >
          {code}
        </ThemedText>
      </ScrollView>
    </View>
  );
}

export const MarkdownRenderer = memo(function MarkdownRenderer({
  content,
}: {
  content: string;
}) {
  const { theme } = useTheme();
  const blocks = useMemo(() => parseMarkdown(content), [content]);
  return (
    <View style={{ gap: 10 }}>
      {blocks.map((block, index) => {
        if (block.type === "hr") {
          return <View key={index} style={{ height: 1, backgroundColor: theme.outlineVariant, marginVertical: 4 }} />;
        }
        if (block.type === "code") {
          return <CodeBlock key={index} code={block.code} language={block.language} />;
        }
        if (block.type === "heading") {
          return (
            <ThemedText
              key={index}
              bold
              style={{
                fontSize: block.level === 1 ? 22 : block.level === 2 ? 18 : 16,
                lineHeight: block.level === 1 ? 30 : block.level === 2 ? 26 : 24,
                color: theme.onSurface,
              }}
            >
              {block.text}
            </ThemedText>
          );
        }
        if (block.type === "quote") {
          return (
            <View
              key={index}
              style={{
                borderLeftWidth: 3,
                borderLeftColor: theme.primary,
                paddingLeft: 12,
                paddingVertical: 2,
                opacity: 0.9,
              }}
            >
              <ThemedText style={{ color: theme.onSurface }}>{renderInline(block.text, theme.onSurface, theme.primary)}</ThemedText>
            </View>
          );
        }
        if (block.type === "list") {
          return (
            <View key={index} style={{ gap: 6, paddingLeft: 4 }}>
              {block.items.map((item, itemIndex) => (
                <View key={itemIndex} style={{ flexDirection: "row", gap: 8 }}>
                  <ThemedText style={{ color: theme.onSurface, width: block.ordered ? 20 : 14 }}>
                    {block.ordered ? `${itemIndex + 1}.` : "•"}
                  </ThemedText>
                  <ThemedText style={{ flex: 1, color: theme.onSurface }}>
                    {renderInline(item, theme.onSurface, theme.primary)}
                  </ThemedText>
                </View>
              ))}
            </View>
          );
        }
        return (
          <ThemedText key={index} style={{ color: theme.onSurface, lineHeight: 24 }}>
            {renderInline(block.text, theme.onSurface, theme.primary)}
          </ThemedText>
        );
      })}
    </View>
  );
});
