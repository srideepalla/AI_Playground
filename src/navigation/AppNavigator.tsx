import React from 'react';
import {TouchableOpacity, View, Text, StyleSheet} from 'react-native';
import {NavigationContainer} from '@react-navigation/native';
import {createDrawerNavigator} from '@react-navigation/drawer';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {createStackNavigator} from '@react-navigation/stack';
import Icon from 'react-native-vector-icons/MaterialIcons';

import LocalModelsScreen from '../screens/LocalModelsScreen';
import ModelMarketScreen from '../screens/ModelMarketScreen';
import BenchmarkScreen from '../screens/BenchmarkScreen';
import ChatScreen from '../screens/ChatScreen';
import DrawerHistoryList from '../components/common/DrawerHistoryList';
import {Colors} from '../theme/colors';

// ─── Navigators ───────────────────────────────────────────────────────────────

const Tab = createBottomTabNavigator();
const Drawer = createDrawerNavigator();
const ChatStack = createStackNavigator();

// ─── Tab bar icon helper ──────────────────────────────────────────────────────

function TabIcon({name, focused}: {name: string; focused: boolean}) {
  return (
    <Icon
      name={name}
      size={24}
      color={focused ? Colors.tabActive : Colors.tabInactive}
    />
  );
}

// ─── Bottom Tabs ──────────────────────────────────────────────────────────────

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: styles.tabBar,
        tabBarActiveTintColor: Colors.tabActive,
        tabBarInactiveTintColor: Colors.tabInactive,
        tabBarLabelStyle: styles.tabLabel,
      }}>
      <Tab.Screen
        name="LocalModels"
        component={LocalModelsScreen}
        options={{
          tabBarLabel: 'Local Models',
          tabBarIcon: ({focused}) => <TabIcon name="storage" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="ModelMarket"
        component={ModelMarketScreen}
        options={{
          tabBarLabel: 'Model Market',
          tabBarIcon: ({focused}) => <TabIcon name="shop" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Benchmark"
        component={BenchmarkScreen}
        options={{
          tabBarLabel: 'Benchmark',
          tabBarIcon: ({focused}) => <TabIcon name="speed" focused={focused} />,
        }}
      />
    </Tab.Navigator>
  );
}

// ─── Chat Stack ───────────────────────────────────────────────────────────────

function ChatStackNavigator() {
  return (
    <ChatStack.Navigator screenOptions={{headerShown: false}}>
      <ChatStack.Screen name="MainTabs" component={MainTabs} />
      <ChatStack.Screen
        name="Chat"
        component={ChatScreen}
        options={{presentation: 'card'}}
      />
    </ChatStack.Navigator>
  );
}

// ─── Root Drawer ──────────────────────────────────────────────────────────────

export type RootDrawerParamList = {
  Main: undefined;
};

export type MainStackParamList = {
  MainTabs: undefined;
  Chat: {
    modelId: string;
    modelName: string;
    sessionId?: string;
    configPath?: string;
  };
};

export default function AppNavigator() {
  return (
    <NavigationContainer>
      <Drawer.Navigator
        drawerContent={props => <DrawerHistoryList {...props} />}
        screenOptions={{
          headerShown: false,
          drawerStyle: styles.drawer,
          drawerPosition: 'left',
          swipeEdgeWidth: 40,
        }}>
        <Drawer.Screen name="Main" component={ChatStackNavigator} />
      </Drawer.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: Colors.tabBackground,
    borderTopWidth: 1,
    borderTopColor: Colors.tabBorder,
    elevation: 4,
    paddingTop: 4,
    // No fixed height — react-navigation adds bottom safe area padding automatically
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '500',
    paddingBottom: 2,
  },
  drawer: {
    width: 280,
    backgroundColor: Colors.background,
  },
});
