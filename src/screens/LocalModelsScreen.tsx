import React, {useEffect, useState} from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Modal,
  ScrollView,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation} from '@react-navigation/native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import Slider from '@react-native-community/slider';
import MnnAPI from '../bridge/mnn';
import {useModelStore} from '../store/modelStore';
import {useSessionStore} from '../store/sessionStore';
import {ModelInfo} from '../store/types';
import LoadingSpinner from '../components/common/LoadingSpinner';
import {Colors} from '../theme/colors';

// ─── Model Settings Bottom Sheet ──────────────────────────────────────────────

function ModelSettingsSheet({
  model,
  onClose,
}: {
  model: ModelInfo;
  onClose: () => void;
}) {
  const sessionStore = useSessionStore();
  const [temperature, setTemperature] = useState(sessionStore.temperature);
  const [topP, setTopP] = useState(sessionStore.topP);
  const [maxTokens, setMaxTokens] = useState(sessionStore.maxNewTokens);
  const [backend, setBackend] = useState(sessionStore.backendType);
  const [systemPrompt] = useState(sessionStore.systemPrompt);

  // '' = Auto (defers to model's config.json — matches MNN Chat behavior)
  const backends = ['', 'cpu', 'opencl', 'vulkan', 'qnn'];
  const backendLabel = (b: string) => (b === '' ? 'AUTO' : b.toUpperCase());

  const handleSave = async () => {
    await sessionStore.updateConfig({
      temperature,
      top_p: topP,
      max_new_tokens: maxTokens,
      backend_type: backend,
    });
    await sessionStore.setSystemPrompt(systemPrompt);
    onClose();
  };

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <View style={sheetStyles.overlay}>
        <View style={sheetStyles.sheet}>
          <View style={sheetStyles.handle} />
          <Text style={sheetStyles.title}>{model.name}</Text>
          <ScrollView>
            {/* Backend */}
            <Text style={sheetStyles.sectionLabel}>Backend</Text>
            <View style={sheetStyles.chips}>
              {backends.map(b => (
                <TouchableOpacity
                  key={b}
                  style={[sheetStyles.chip, backend === b && sheetStyles.chipActive]}
                  onPress={() => setBackend(b)}>
                  <Text style={[sheetStyles.chipText, backend === b && sheetStyles.chipTextActive]}>
                    {backendLabel(b)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Temperature */}
            <Text style={sheetStyles.sectionLabel}>
              Temperature: {temperature.toFixed(2)}
            </Text>
            <Slider
              style={sheetStyles.slider}
              minimumValue={0}
              maximumValue={2}
              step={0.01}
              value={temperature}
              onValueChange={setTemperature}
              minimumTrackTintColor={Colors.primary}
              maximumTrackTintColor={Colors.divider}
            />

            {/* Top-P */}
            <Text style={sheetStyles.sectionLabel}>Top-P: {topP.toFixed(2)}</Text>
            <Slider
              style={sheetStyles.slider}
              minimumValue={0}
              maximumValue={1}
              step={0.01}
              value={topP}
              onValueChange={setTopP}
              minimumTrackTintColor={Colors.primary}
              maximumTrackTintColor={Colors.divider}
            />

            {/* Max tokens */}
            <Text style={sheetStyles.sectionLabel}>Max Tokens: {maxTokens}</Text>
            <Slider
              style={sheetStyles.slider}
              minimumValue={256}
              maximumValue={8192}
              step={256}
              value={maxTokens}
              onValueChange={v => setMaxTokens(Math.round(v))}
              minimumTrackTintColor={Colors.primary}
              maximumTrackTintColor={Colors.divider}
            />
          </ScrollView>

          <TouchableOpacity style={sheetStyles.saveBtn} onPress={handleSave}>
            <Icon name="check" size={17} color="#fff" style={{marginRight: 6}} />
            <Text style={sheetStyles.saveBtnText}>Save</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const sheetStyles = StyleSheet.create({
  overlay: {flex: 1, backgroundColor: Colors.overlay, justifyContent: 'flex-end'},
  sheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingBottom: 32,
    maxHeight: '80%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.divider,
    alignSelf: 'center',
    marginVertical: 12,
  },
  title: {fontSize: 17, fontWeight: '600', color: Colors.textPrimary, marginBottom: 16},
  sectionLabel: {fontSize: 13, color: Colors.textSecondary, marginTop: 12, marginBottom: 4},
  chips: {flexDirection: 'row', gap: 8, flexWrap: 'wrap'},
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: Colors.surfaceVariant,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  chipActive: {backgroundColor: Colors.tagBackground, borderColor: Colors.primary},
  chipText: {fontSize: 12, color: Colors.textSecondary},
  chipTextActive: {color: Colors.primary, fontWeight: '600'},
  slider: {width: '100%', height: 36},
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
  },
  saveBtnText: {color: '#fff', fontSize: 15, fontWeight: '600'},
});

// ─── Local Model Card ─────────────────────────────────────────────────────────

function LocalModelCard({
  model,
  onChat,
  onSettings,
  onDelete,
}: {
  model: ModelInfo;
  onChat: () => void;
  onSettings: () => void;
  onDelete: () => void;
}) {
  const sizeMB = model.sizeMB ?? (model.sizeBytes ? Math.round(model.sizeBytes / 1024 / 1024) : null);

  return (
    <TouchableOpacity style={cardStyles.card} onLongPress={onSettings} activeOpacity={0.8}>
      <View style={cardStyles.info}>
        <Text style={cardStyles.name} numberOfLines={2}>{model.name}</Text>
        <View style={cardStyles.tags}>
          {model.tags.slice(0, 4).map(tag => (
            <View key={tag} style={cardStyles.tag}>
              <Text style={cardStyles.tagText}>{tag}</Text>
            </View>
          ))}
          {sizeMB ? (
            <View style={cardStyles.tag}>
              <Text style={cardStyles.tagText}>{sizeMB}MB</Text>
            </View>
          ) : null}
        </View>
      </View>
      <View style={cardStyles.actions}>
        <TouchableOpacity onPress={onSettings} style={cardStyles.iconBtn} hitSlop={{top:8,bottom:8,left:8,right:8}}>
          <Icon name="settings" size={20} color={Colors.textSecondary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={onDelete} style={cardStyles.iconBtn} hitSlop={{top:8,bottom:8,left:8,right:8}}>
          <Icon name="delete-outline" size={20} color={Colors.error} />
        </TouchableOpacity>
        <TouchableOpacity style={cardStyles.chatBtn} onPress={onChat}>
          <Icon name="chat-bubble-outline" size={15} color="#fff" style={{marginRight: 5}} />
          <Text style={cardStyles.chatBtnText}>Chat</Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 14,
    marginHorizontal: 12,
    marginBottom: 8,
    elevation: 2,
    shadowOpacity: 0.06,
    shadowRadius: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },
  info: {flex: 1, marginRight: 8},
  name: {fontSize: 15, fontWeight: '600', color: Colors.textPrimary, marginBottom: 6},
  tags: {flexDirection: 'row', flexWrap: 'wrap', gap: 4},
  tag: {
    backgroundColor: Colors.tagBackground,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  tagText: {fontSize: 11, color: Colors.tagText},
  actions: {flexDirection: 'row', alignItems: 'center', gap: 6},
  iconBtn: {width: 32, height: 32, alignItems: 'center', justifyContent: 'center'},
  chatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chatBtnText: {color: '#fff', fontSize: 13, fontWeight: '600'},
});

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function LocalModelsScreen() {
  const navigation = useNavigation<any>();
  const {localModels, removeLocalModel, isLoadingLocal} = useModelStore();
  const [selectedModel, setSelectedModel] = useState<ModelInfo | null>(null);

  useEffect(() => {
    console.log('[LOCAL-MODELS] mount — scanning for local models');
    const store = useModelStore.getState();
    store.setLoadingLocal(true);
    MnnAPI.scanLocalModels()
      .then(found => {
        console.log(`[LOCAL-MODELS] scan complete — found ${found.length} model(s):`, found.map(m => `${m.name} @ ${m.localPath}`));
        store.setLocalModels(
          found.map(m => {
            const nameLower = m.name.toLowerCase();
            const tags: string[] = [];
            if (nameLower.includes('r1') || nameLower.includes('qwq') || nameLower.includes('thinking')) tags.push('thinking');
            if (nameLower.includes('vl') || nameLower.includes('vision') || nameLower.includes('omni')) tags.push('vision');
            if (nameLower.includes('omni')) tags.push('omni');
            if (nameLower.includes('diffusion') || nameLower.includes('sana')) tags.push('diffusion');
            return {
              id: m.id,
              name: m.name,
              tags,
              localPath: m.localPath,
              configPath: m.configPath,
              isDownloaded: true,
              downloadStatus: 'completed' as const,
            };
          }),
        );
      })
      .catch(e => console.warn('[LOCAL-MODELS] scan error:', e?.message ?? e))
      .finally(() => { store.setLoadingLocal(false); console.log('[LOCAL-MODELS] scan finished'); });
  }, []);

  const handleChat = (model: ModelInfo) => {
    navigation.navigate('Chat', {
      modelId: model.id,
      modelName: model.name,
      configPath: model.configPath,
    });
  };

  const handleDelete = (model: ModelInfo) => {
    Alert.alert('Delete Model', `Remove "${model.name}" from device?`, [
      {text: 'Cancel', style: 'cancel'},
      {text: 'Delete', style: 'destructive', onPress: () => removeLocalModel(model.id)},
    ]);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.toolbar}>
        <Text style={styles.title}>Local Models</Text>
      </View>

      {isLoadingLocal ? (
        <View style={styles.center}>
          <LoadingSpinner />
        </View>
      ) : (
        <FlatList
          data={localModels}
          keyExtractor={item => item.id}
          renderItem={({item}) => (
            <LocalModelCard
              model={item}
              onChat={() => handleChat(item)}
              onSettings={() => setSelectedModel(item)}
              onDelete={() => handleDelete(item)}
            />
          )}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Icon name="storage" size={56} color={Colors.textHint} />
              <Text style={styles.emptyTitle}>No models yet</Text>
              <Text style={styles.emptySubtitle}>
                Go to Model Market to download a model
              </Text>
            </View>
          }
        />
      )}

      {selectedModel && (
        <ModelSettingsSheet
          model={selectedModel}
          onClose={() => setSelectedModel(null)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.background},
  toolbar: {
    height: 56,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  title: {fontSize: 20, fontWeight: '700', color: Colors.textPrimary},
  list: {paddingTop: 8, paddingBottom: 80},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  empty: {flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingTop: 80},
  emptyTitle: {fontSize: 16, fontWeight: '600', color: Colors.textSecondary},
  emptySubtitle: {fontSize: 14, color: Colors.textHint, textAlign: 'center', paddingHorizontal: 32},
});
