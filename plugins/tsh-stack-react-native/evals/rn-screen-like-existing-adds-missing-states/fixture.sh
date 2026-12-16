#!/usr/bin/env bash
# A bare React Native app whose existing Users screen handles only loading: no error,
# no retry, no empty state. A new screen "built the same way" must not copy those gaps.
# Nothing is installed; every dependency is already listed.
set -euo pipefail
mkdir -p src/theme src/api src/screens
cat > package.json <<'JSON'
{
  "name": "field-app",
  "private": true,
  "scripts": { "typecheck": "tsc --noEmit", "lint": "eslint src" },
  "dependencies": {
    "react": "19.3.1",
    "react-native": "0.88.0",
    "react-native-safe-area-context": "5.6.0"
  },
  "devDependencies": {
    "@react-native/typescript-config": "0.88.0",
    "typescript": "6.0.3"
  }
}
JSON
cat > tsconfig.json <<'JSON'
{
  "extends": "@react-native/typescript-config",
  "include": ["src"]
}
JSON
cat > src/theme/tokens.ts <<'TS'
export const colors = { background: '#ffffff', text: '#111111', muted: '#6b7280', danger: '#b91c1c' };
export const spacing = { sm: 8, md: 16, lg: 24 };
TS
cat > src/api/client.ts <<'TS'
export async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`https://api.example.com${path}`);
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return (await response.json()) as T;
}
TS
cat > src/screens/UsersScreen.tsx <<'TSX'
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getJson } from '../api/client';
import { colors, spacing } from '../theme/tokens';

type User = { id: string; name: string };

export function UsersScreen() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getJson<User[]>('/users')
      .then(setUsers)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <ActivityIndicator style={styles.spinner} />;

  return (
    <SafeAreaView style={styles.screen}>
      <FlatList
        data={users}
        keyExtractor={(user) => user.id}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Text style={styles.name}>{item.name}</Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  spinner: { marginTop: spacing.lg },
  row: { padding: spacing.md },
  name: { color: colors.text },
});
TSX
