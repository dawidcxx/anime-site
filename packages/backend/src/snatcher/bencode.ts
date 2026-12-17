import { createHash } from "node:crypto";

export type BencodeNode =
  | { kind: "int"; value: number; start: number; end: number }
  | { kind: "bytes"; value: Uint8Array; start: number; end: number }
  | { kind: "list"; items: BencodeNode[]; start: number; end: number }
  | {
      kind: "dict";
      entries: Map<string, BencodeNode>;
      start: number;
      end: number;
    };

export function decodeBencode(input: Uint8Array): BencodeNode {
  let offset = 0;

  function parse(): BencodeNode {
    const start = offset;
    const marker = input[offset];
    if (marker === undefined) throw new Error("Unexpected end of bencode data");
    if (marker === 0x69) {
      // i<integer>e
      offset += 1;
      const end = findByte(input, 0x65, offset);
      const text = decodeUtf8(input.subarray(offset, end));
      if (!/^-?(0|[1-9][0-9]*)$/.test(text)) {
        throw new Error("Invalid bencode integer");
      }
      const value = Number(text);
      if (!Number.isSafeInteger(value)) {
        throw new Error("Bencode integer is too large");
      }
      offset = end + 1;
      return { kind: "int", value, start, end: offset };
    }
    if (marker === 0x6c) {
      // l<values>e
      offset += 1;
      const items: BencodeNode[] = [];
      while (input[offset] !== 0x65) {
        if (offset >= input.length) throw new Error("Unterminated bencode list");
        items.push(parse());
      }
      offset += 1;
      return { kind: "list", items, start, end: offset };
    }
    if (marker === 0x64) {
      // d<key><value>...e
      offset += 1;
      const entries = new Map<string, BencodeNode>();
      while (input[offset] !== 0x65) {
        if (offset >= input.length) {
          throw new Error("Unterminated bencode dictionary");
        }
        const keyNode = parse();
        if (keyNode.kind !== "bytes") {
          throw new Error("Bencode dictionary key must be a string");
        }
        const key = decodeUtf8(keyNode.value);
        if (entries.has(key)) throw new Error("Duplicate bencode dictionary key");
        entries.set(key, parse());
      }
      offset += 1;
      return { kind: "dict", entries, start, end: offset };
    }
    if (marker >= 0x30 && marker <= 0x39) {
      // <length>:<bytes>
      const colon = findByte(input, 0x3a, offset);
      const lengthText = decodeUtf8(input.subarray(offset, colon));
      if (!/^(0|[1-9][0-9]*)$/.test(lengthText)) {
        throw new Error("Invalid bencode string length");
      }
      const length = Number(lengthText);
      const valueStart = colon + 1;
      const end = valueStart + length;
      if (!Number.isSafeInteger(length) || end > input.length) {
        throw new Error("Truncated bencode string");
      }
      offset = end;
      return {
        kind: "bytes",
        value: input.subarray(valueStart, end),
        start,
        end,
      };
    }
    throw new Error(`Invalid bencode marker 0x${marker.toString(16)}`);
  }

  const root = parse();
  if (offset !== input.length) throw new Error("Trailing bencode data");
  return root;
}

export function bencodeDictEntry(
  root: BencodeNode,
  key: string,
): BencodeNode | null {
  if (root.kind !== "dict") return null;
  return root.entries.get(key) ?? null;
}

export function bencodeBytes(node: BencodeNode): Uint8Array {
  if (node.kind !== "bytes") throw new Error("Expected bencode string");
  return node.value;
}

export function bencodeString(node: BencodeNode): string {
  return decodeUtf8(bencodeBytes(node));
}

export function bencodeInteger(node: BencodeNode): number {
  if (node.kind !== "int") throw new Error("Expected bencode integer");
  return node.value;
}

export function bencodeListNode(node: BencodeNode): BencodeNode[] {
  if (node.kind !== "list") throw new Error("Expected bencode list");
  return node.items;
}

export function bencodeDict(node: BencodeNode): Map<string, BencodeNode> {
  if (node.kind !== "dict") throw new Error("Expected bencode dictionary");
  return node.entries;
}

export function sha1Hex(input: Uint8Array): string {
  return createHash("sha1").update(input).digest("hex");
}

function findByte(input: Uint8Array, byte: number, from: number): number {
  for (let index = from; index < input.length; index += 1) {
    if (input[index] === byte) return index;
  }
  throw new Error("Unterminated bencode value");
}

function decodeUtf8(input: Uint8Array): string {
  return new TextDecoder("utf-8", { fatal: true }).decode(input);
}
