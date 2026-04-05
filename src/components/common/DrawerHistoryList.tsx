import React, {useCallback} from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Alert,
} from 'react-native';
import {DrawerContentComponentProps} from '@react-navigation/drawer';
import Icon from 'react-native-vector-icons/MaterialIcons';
import {useChatStore} from '../../store/chatStore';
import {ChatSessionMeta} from '../../store/types';
import {Colors} from '../../theme/colors';

export default function DrawerHistoryList({navigation}: DrawerContentComponentProps) {
  const sessions = useChatStore(s => s.sessions);
  const removeSession = useChatStore(s => s.removeSession);

  const handleSessionTap = useCallback(
    (session: ChatSessionMeta) => {
      navigation.closeDrawer();
      // Navigate to chat and resume session
      navigation.navigate('Main', {
        screen: 'Chat',
        params: {
          modelId: session.modelId,
          modelName: session.modelName,
          sessionId: session.sessionId,
        },
      } as any);
    },
    [navigation],
  );

  const handleDelete = useCallback(
    (session: ChatSessionMeta) => {
      Alert.alert('Delete Chat', 'Remove this chat session?', [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => removeSession(session.sessionId),
        },
      ]);
    },
    [removeSession],
  );

  const renderItem = ({item}: {item: ChatSessionMeta}) => (
    <TouchableOpacity
      style={styles.item}
      onPress={() => handleSessionTap(item)}
      activeOpacity={0.7}>
      <View style={styles.itemContent}>
        <Icon name="chat-bubble-outline" size={18} color={Colors.textSecondary} />
        <View style={styles.itemText}>
          <Text style={styles.modelName} numberOfLines={1}>
            {item.modelName}
          </Text>
          <Text style={styles.preview} numberOfLines={1}>
            {item.firstMessage ?? 'New conversation'}
          </Text>
        </View>
      </View>
      <TouchableOpacity
        onPress={() => handleDelete(item)}
        hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
        <Icon name="delete-outline" size={18} color={Colors.textHint} />
      </TouchableOpacity>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Icon name="history" size={20} color={Colors.textPrimary} />
        <Text style={styles.headerTitle}>Chat History</Text>
      </View>
      {sessions.length === 0 ? (
        <View style={styles.empty}>
          <Icon name="chat-bubble-outline" size={40} color={Colors.textHint} />
          <Text style={styles.emptyText}>No chats yet</Text>
        </View>
      ) : (
        <FlatList
          data={sessions}
          keyExtractor={item => item.sessionId}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.background},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  headerTitle: {fontSize: 16, fontWeight: '600', color: Colors.textPrimary},
  list: {paddingVertical: 4},
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.divider,
  },
  itemContent: {flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10},
  itemText: {flex: 1},
  modelName: {fontSize: 13, fontWeight: '600', color: Colors.textPrimary},
  preview: {fontSize: 12, color: Colors.textSecondary, marginTop: 2},
  empty: {flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8},
  emptyText: {fontSize: 14, color: Colors.textHint},
});
