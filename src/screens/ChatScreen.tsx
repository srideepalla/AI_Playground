import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Text,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation, useRoute, RouteProp} from '@react-navigation/native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import {launchCamera, launchImageLibrary} from 'react-native-image-picker';
import DocumentPicker from 'react-native-document-picker';

import MnnAPI from '../bridge/mnn';

const TAG = '[CHAT-SCREEN]';
import {useChatStore} from '../store/chatStore';
import {useSessionStore} from '../store/sessionStore';
import {useModelStore} from '../store/modelStore';
import {ChatMessage, AttachedMedia, ModelInfo} from '../store/types';
import UserMessageBubble from '../components/chat/UserMessageBubble';
import AssistantMessageBubble from '../components/chat/AssistantMessageBubble';
import ChatInputBar from '../components/chat/ChatInputBar';
import ModelSwitcherDropdown from '../components/chat/ModelSwitcherDropdown';
import ModelSettingsSheet from '../components/chat/ModelSettingsSheet';
import LoadingSpinner from '../components/common/LoadingSpinner';
import {Colors} from '../theme/colors';
import {MainStackParamList} from '../navigation/AppNavigator';

type ChatRoute = RouteProp<MainStackParamList, 'Chat'>;

export default function ChatScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<ChatRoute>();
  const {modelId, modelName, configPath: routeConfigPath} = route.params;

  const flatListRef = useRef<FlatList>(null);
  const tokenSubRef = useRef<any>(null);
  const completeSubRef = useRef<any>(null);

  // Store state
  const messages = useChatStore(s => s.messages);
  const activeModelName = useChatStore(s => s.activeModelName);
  const isGenerating = useChatStore(s => s.isGenerating);
  const startNewChat = useChatStore(s => s.startNewChat);
  const addUserMessage = useChatStore(s => s.addUserMessage);
  const addAssistantPlaceholder = useChatStore(s => s.addAssistantPlaceholder);
  const appendToken = useChatStore(s => s.appendToken);
  const finaliseAssistantMessage = useChatStore(s => s.finaliseAssistantMessage);
  const cancelGeneration = useChatStore(s => s.cancelGeneration);
  const setGenerating = useChatStore(s => s.setGenerating);
  const setGeneratedImage = useChatStore(s => s.setGeneratedImage);

  const sessionStore = useSessionStore();
  const localModels = useModelStore(s => s.localModels);

  // Local UI state
  const [attachedMedia, setAttachedMedia] = useState<AttachedMedia[]>([]);
  const [isModelLoading, setIsModelLoading] = useState(false);
  const [showScrollFab, setShowScrollFab] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // Model type flags
  const currentModel = localModels.find(m => m.id === modelId);
  const tags = currentModel?.tags ?? [];
  const isR1 = tags.some(t => t.toLowerCase().includes('r1') || t.toLowerCase().includes('thinking'));
  const isOmni = tags.some(t => t.toLowerCase().includes('omni'));
  const isDiffusion = tags.some(t => t === 'diffusion');

  // ── Session initialization ────────────────────────────────────────────────

  useEffect(() => {
    initSession();
    return () => {
      // Unsubscribe events on unmount
      tokenSubRef.current?.remove();
      completeSubRef.current?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelId]);

  const initSession = async () => {
    console.log(`${TAG} initSession modelId="${modelId}" modelName="${modelName}"`);
    setIsModelLoading(true);
    try {
      // Resolve the actual config.json path — priority: nav param > store localPath > fallback
      const storeModel = useModelStore.getState().localModels.find(m => m.id === modelId);
      const resolvedPath = routeConfigPath ?? storeModel?.configPath ?? storeModel?.localPath;
      if (!resolvedPath) {
        throw new Error(`Model path not found for "${modelName}". Go to Local Models and tap Chat.`);
      }
      console.log(`${TAG} initSession resolvedPath="${resolvedPath}"`);
      const sessionId = await sessionStore.loadModel(resolvedPath, modelName);
      console.log(`${TAG} initSession model loaded sessionId=${sessionId}`);
      startNewChat(modelId, modelName, sessionId);
      subscribeEvents(sessionId);
    } catch (e: any) {
      console.error(`${TAG} initSession FAILED:`, e?.message ?? e);
      Alert.alert('Model Load Failed', e?.message ?? 'Unknown error');
    } finally {
      setIsModelLoading(false);
    }
  };

  const subscribeEvents = (sessionId: string) => {
    console.log(`${TAG} subscribeEvents sessionId=${sessionId}`);
    tokenSubRef.current?.remove();
    completeSubRef.current?.remove();

    let tokenCount = 0;
    tokenSubRef.current = MnnAPI.onToken(event => {
      if (event.sessionId === sessionId) {
        tokenCount++;
        if (tokenCount === 1) console.log(`${TAG} onToken first token received`);
        appendToken(event.token);
      } else {
        console.warn(`${TAG} onToken ignored — event.sessionId=${event.sessionId} != ${sessionId}`);
      }
    });

    completeSubRef.current = MnnAPI.onGenerateComplete(event => {
      console.log(`${TAG} onGenerateComplete sessionId=${event.sessionId} totalTokens=${tokenCount}`);
      tokenCount = 0;
    });
  };

  // ── Send message ──────────────────────────────────────────────────────────

  const handleSend = useCallback(
    async (text: string, media: AttachedMedia[]) => {
      const {activeSessionId} = sessionStore;
      console.log(`${TAG} handleSend textLen=${text.length} mediaCount=${media.length} sessionId=${activeSessionId ?? 'none'} isGenerating=${isGenerating}`);
      if (!activeSessionId || isGenerating) {
        console.warn(`${TAG} handleSend blocked — ${!activeSessionId ? 'no session' : 'already generating'}`);
        return;
      }

      let prompt = text;
      const imagePaths = media.filter(m => m.type === 'image').map(m => m.uri);
      if (imagePaths.length > 0) {
        const imgTags = imagePaths.map(p => `<img>${p}</img>`).join('\n');
        prompt = imgTags + (text ? '\n' + text : '');
        console.log(`${TAG} handleSend vision prompt imgCount=${imagePaths.length}`);
      }

      setAttachedMedia([]);
      addUserMessage(text, media.length > 0 ? media : undefined);
      addAssistantPlaceholder();
      setGenerating(true, activeSessionId);

      if (isDiffusion) {
        // ── Diffusion: generate image from text prompt ───────────────────────
        try {
          const imagePath = await MnnAPI.generateDiffusion(activeSessionId, prompt);
          console.log(`${TAG} handleSend diffusion done imagePath=${imagePath}`);
          setGeneratedImage(imagePath);
          setGenerating(false);
        } catch (e: any) {
          console.error(`${TAG} handleSend diffusion FAILED:`, e?.message ?? e);
          cancelGeneration();
          Alert.alert('Image generation failed', e?.message ?? 'Unknown error');
        }
      } else {
        // ── LLM: stream tokens ───────────────────────────────────────────────
        try {
          const result = await MnnAPI.generate(activeSessionId, prompt, true);
          console.log(`${TAG} handleSend generate done prefill=${result.prefillMs.toFixed(0)}ms decode=${result.decodeMs.toFixed(0)}ms tok=${result.decodeTokens}`);
          finaliseAssistantMessage({
            prefillMs: result.prefillMs,
            decodeMs: result.decodeMs,
            promptTokens: result.promptTokens,
            decodeTokens: result.decodeTokens,
          });
        } catch (e: any) {
          console.error(`${TAG} handleSend generate FAILED:`, e?.message ?? e);
          cancelGeneration();
          if (!e?.message?.includes('cancel')) {
            Alert.alert('Generation failed', e?.message ?? 'Unknown error');
          }
        }
      }
    },
    [sessionStore, isGenerating, isDiffusion, addUserMessage, addAssistantPlaceholder,
     setGenerating, setGeneratedImage, finaliseAssistantMessage, cancelGeneration, appendToken],
  );

  const handleStop = useCallback(() => {
    const {activeSessionId} = sessionStore;
    console.log(`${TAG} handleStop sessionId=${activeSessionId ?? 'none'}`);
    if (activeSessionId) MnnAPI.stopGeneration(activeSessionId);
    cancelGeneration();
  }, [sessionStore, cancelGeneration]);

  // ── New session ───────────────────────────────────────────────────────────

  const handleNewSession = useCallback(async () => {
    console.log(`${TAG} handleNewSession`);
    const newId = await sessionStore.resetChat();
    if (newId) {
      console.log(`${TAG} handleNewSession newSessionId=${newId}`);
      startNewChat(modelId, modelName, newId);
    }
  }, [sessionStore, startNewChat, modelId, modelName]);

  // ── Model switch ──────────────────────────────────────────────────────────

  const handleModelSelect = useCallback(
    (model: ModelInfo) => {
      if (model.id === modelId) return;
      navigation.replace('Chat', {
        modelId: model.id,
        modelName: model.name,
        configPath: model.configPath,
      });
    },
    [navigation, modelId],
  );

  // ── Media pickers ─────────────────────────────────────────────────────────

  const handleCameraPick = () =>
    launchCamera({mediaType: 'photo', quality: 0.8}, res => {
      if (res.assets?.[0]?.uri)
        setAttachedMedia(prev => [...prev, {type: 'image', uri: res.assets![0].uri!}]);
    });

  const handleImagePick = () =>
    launchImageLibrary({mediaType: 'photo', selectionLimit: 4}, res => {
      if (res.assets)
        setAttachedMedia(prev => [
          ...prev,
          ...res.assets!.map(a => ({type: 'image' as const, uri: a.uri!})),
        ]);
    });

  const handleAudioPick = async () => {
    try {
      const res = await DocumentPicker.pickSingle({type: DocumentPicker.types.audio});
      setAttachedMedia(prev => [...prev, {type: 'audio', uri: res.uri, name: res.name ?? ''}]);
    } catch (_) {}
  };

  const handleVideoPick = async () => {
    try {
      const res = await DocumentPicker.pickSingle({type: DocumentPicker.types.video});
      setAttachedMedia(prev => [...prev, {type: 'video', uri: res.uri, name: res.name ?? ''}]);
    } catch (_) {}
  };

  // ── Thinking toggle ───────────────────────────────────────────────────────

  const handleToggleThinking = () =>
    sessionStore.setThinkingEnabled(!sessionStore.thinkingEnabled);

  // ── Render ────────────────────────────────────────────────────────────────

  const renderMessage = ({item}: {item: ChatMessage}) => {
    if (item.role === 'user') return <UserMessageBubble message={item} />;
    return <AssistantMessageBubble message={item} />;
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Toolbar */}
      <View style={styles.toolbar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Icon name="arrow-back" size={24} color={Colors.toolbarIcon} />
        </TouchableOpacity>

        <View style={styles.toolbarCenter}>
          <ModelSwitcherDropdown
            currentModelName={activeModelName || modelName}
            onSelect={handleModelSelect}
          />
        </View>

        <TouchableOpacity onPress={handleNewSession} style={styles.toolbarAction}>
          <Icon name="edit-note" size={24} color={Colors.toolbarIcon} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setShowSettings(true)}
          style={styles.settingsBtn}
          activeOpacity={0.7}>
          <Icon name="tune" size={20} color={Colors.primary} />
        </TouchableOpacity>
      </View>

      <ModelSettingsSheet
        visible={showSettings}
        onClose={() => setShowSettings(false)}
      />

      {/* Message list */}
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={item => item.id}
        renderItem={renderMessage}
        contentContainerStyle={styles.messageList}
        onContentSizeChange={() =>
          flatListRef.current?.scrollToEnd({animated: true})
        }
        onScroll={e => {
          const {contentOffset, contentSize, layoutMeasurement} = e.nativeEvent;
          const distFromBottom = contentSize.height - contentOffset.y - layoutMeasurement.height;
          setShowScrollFab(distFromBottom > 120);
        }}
        scrollEventThrottle={200}
        removeClippedSubviews
        maxToRenderPerBatch={8}
        windowSize={10}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Icon name="chat" size={48} color={Colors.textHint} />
            <Text style={styles.emptyText}>Start a conversation</Text>
          </View>
        }
      />

      {/* Scroll to bottom FAB */}
      {showScrollFab && (
        <TouchableOpacity
          style={styles.scrollFab}
          onPress={() => flatListRef.current?.scrollToEnd({animated: true})}
          activeOpacity={0.8}>
          <Icon name="keyboard-arrow-down" size={22} color={Colors.textSecondary} />
        </TouchableOpacity>
      )}

      {/* Input area */}
      <ChatInputBar
        onSend={handleSend}
        onStop={handleStop}
        onVoiceChat={() => {/* TODO: launch VoiceChat screen */}}
        onImagePick={handleImagePick}
        onCameraPick={handleCameraPick}
        onAudioPick={handleAudioPick}
        onVideoPick={handleVideoPick}
        isGenerating={isGenerating}
        supportsThinking={isR1}
        thinkingEnabled={sessionStore.thinkingEnabled}
        onToggleThinking={handleToggleThinking}
        supportsAudioOutput={isOmni}
        attachedMedia={attachedMedia}
        onRemoveMedia={i => setAttachedMedia(prev => prev.filter((_, idx) => idx !== i))}
      />

      {/* Model loading overlay */}
      {isModelLoading && (
        <View style={styles.loadingOverlay}>
          <LoadingSpinner size={48} />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.background},
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    paddingHorizontal: 4,
    backgroundColor: Colors.toolbar,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
    elevation: 2,
  },
  backBtn: {width: 44, height: 44, alignItems: 'center', justifyContent: 'center'},
  toolbarCenter: {flex: 1, alignItems: 'center'},
  toolbarAction: {width: 44, height: 44, alignItems: 'center', justifyContent: 'center'},
  settingsBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary + '18',
    marginRight: 6,
    borderWidth: 1,
    borderColor: Colors.primary + '40',
  },
  messageList: {
    paddingHorizontal: 4,
    paddingVertical: 12,
    flexGrow: 1,
  },
  emptyState: {flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 60},
  emptyText: {fontSize: 14, color: Colors.textHint},
  scrollFab: {
    position: 'absolute',
    bottom: 90,
    alignSelf: 'center',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowOpacity: 0.15,
    shadowRadius: 4,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
