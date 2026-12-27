import { Tabs } from 'expo-router';
import { View } from 'react-native';

export default function TabsLayout() {
  return (
    <Tabs>
      <Tabs.Screen
        name="(tabs)/index"
        options={{ title: 'Home', tabBarIcon: ({ focused }) => ({ focused }) }}
      />
      <Tabs.Screen
        name="(tabs)/profile"
        options={{ title: 'Profile', tabBarIcon: ({ focused }) => ({ focused }) }}
      />
    </Tabs>
  );
}
