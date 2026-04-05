import React, {useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  FlatList,
  StyleSheet,
  SafeAreaView,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import {useModelStore} from '../../store/modelStore';
import {ModelInfo} from '../../store/types';
import {Colors} from '../../theme/colors';

interface Props {
  currentModelName: string;
  onSelect: (model: ModelInfo) => void;
}

/**
 * Toolbar model switcher dropdown — matches MNN Chat's ModelSwitcherView.
 * Shows current model name in toolbar; tapping opens a picker.
 */
export default function ModelSwitcherDropdown({currentModelName, onSelect}: Props) {
  const [visible, setVisible] = useState(false);
  const localModels = useModelStore(s => s.localModels);

  const handleSelect = (model: ModelInfo) => {
    setVisible(false);
    onSelect(model);
  };

  return (
    <>
      <TouchableOpacity
        style={styles.trigger}
        onPress={() => setVisible(true)}
        activeOpacity={0.7}>
        <Text style={styles.modelName} numberOfLines={1}>
          {currentModelName || 'Select Model'}
        </Text>
        <Icon name="arrow-drop-down" size={20} color={Colors.toolbarText} />
      </TouchableOpacity>

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}>
        <TouchableOpacity
          style={styles.overlay}
          activeOpacity={1}
          onPress={() => setVisible(false)}>
          <SafeAreaView>
            <View style={styles.sheet}>
              <Text style={styles.sheetTitle}>Select Model</Text>
              <FlatList
                data={localModels}
                keyExtractor={item => item.id}
                renderItem={({item}) => (
                  <TouchableOpacity
                    style={[
                      styles.modelItem,
                      item.name === currentModelName && styles.modelItemActive,
                    ]}
                    onPress={() => handleSelect(item)}
                    activeOpacity={0.7}>
                    <View style={styles.modelItemContent}>
                      <Text style={styles.modelItemName}>{item.name}</Text>
                      <Text style={styles.modelItemTags}>
                        {item.tags.slice(0, 3).join(' · ')}
                      </Text>
                    </View>
                    {item.name === currentModelName && (
                      <Icon name="check" size={18} color={Colors.primary} />
                    )}
                  </TouchableOpacity>
                )}
                ListEmptyComponent={
                  <Text style={styles.empty}>No models downloaded yet</Text>
                }
              />
            </View>
          </SafeAreaView>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    maxWidth: 200,
  },
  modelName: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.toolbarText,
    maxWidth: 160,
  },
  overlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'flex-start',
    paddingTop: 56,
  },
  sheet: {
    backgroundColor: Colors.background,
    marginHorizontal: 16,
    borderRadius: 16,
    maxHeight: 400,
    paddingVertical: 8,
    elevation: 8,
  },
  sheetTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
    paddingHorizontal: 16,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  modelItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.divider,
  },
  modelItemActive: {backgroundColor: Colors.tagBackground},
  modelItemContent: {flex: 1},
  modelItemName: {fontSize: 14, fontWeight: '500', color: Colors.textPrimary},
  modelItemTags: {fontSize: 12, color: Colors.textSecondary, marginTop: 2},
  empty: {
    textAlign: 'center',
    color: Colors.textHint,
    padding: 20,
    fontSize: 14,
  },
});
