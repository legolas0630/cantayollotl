import React from 'react';
import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { useI18n } from '../../lib/i18n';

export default function TabsLayout() {
  const { t } = useI18n();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: '#070b16',
          borderTopColor: '#1e293b',
          borderTopWidth: 1,
        },
        tabBarActiveTintColor: '#4ade80',
        tabBarInactiveTintColor: '#94a3b8',
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabHome'),
          tabBarIcon: ({ focused }: { focused: boolean }) => (
            <View
              style={{
                width: 16,
                height: 16,
                borderRadius: 4,
                transform: [{ rotate: '45deg' }],
                backgroundColor: focused ? '#4ade80' : '#334155',
              }}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="progress"
        options={{
          title: t('tabProgress'),
          tabBarIcon: ({ focused }: { focused: boolean }) => (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-end',
                gap: 2,
                height: 16,
              }}
            >
              <View
                style={{
                  width: 4,
                  height: 7,
                  borderRadius: 2,
                  backgroundColor: focused ? '#fbbf24' : '#334155',
                }}
              />
              <View
                style={{
                  width: 4,
                  height: 12,
                  borderRadius: 2,
                  backgroundColor: focused ? '#4ade80' : '#334155',
                }}
              />
              <View
                style={{
                  width: 4,
                  height: 16,
                  borderRadius: 2,
                  backgroundColor: focused ? '#38bdf8' : '#334155',
                }}
              />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('tabProfile'),
          tabBarIcon: ({ focused }: { focused: boolean }) => (
            <View
              style={{
                width: 16,
                height: 16,
                borderRadius: 8,
                backgroundColor: focused ? '#38bdf8' : '#334155',
              }}
            />
          ),
        }}
      />
    </Tabs>
  );
}
