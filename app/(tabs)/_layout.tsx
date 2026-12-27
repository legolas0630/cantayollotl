import { Tabs } from 'expo-router';
import { View } from 'react-native';

export default function TabsLayout() {
  return (
    <Tabs>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused }: { focused: boolean }) => (
            <View
              style={{
                width: 18,
                height: 18,
                borderRadius: 9,
                backgroundColor: focused ? '#4ade80' : '#334155',
              }}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ focused }: { focused: boolean }) => (
            <View
              style={{
                width: 18,
                height: 18,
                borderRadius: 9,
                backgroundColor: focused ? '#38bdf8' : '#334155',
              }}
            />
          ),
        }}
      />
    </Tabs>
  );
}
