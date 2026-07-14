import { StatusBar } from 'expo-status-bar'
import { SafeAreaView, StyleSheet, View, Text, TouchableOpacity, FlatList, Alert } from 'react-native'
import { useState, useEffect, useCallback } from 'react'
import * as LocalAuthentication from 'expo-local-authentication'
import * as SecureStore from 'expo-secure-store'

interface Note {
  id: string
  title: string
  preview: string
  date: string
  locked: boolean
}

const PIN_KEY = 'note_lock_pin'
const BIOMETRIC_ENABLED_KEY = 'biometric_enabled'

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substr(2)
}

export default function App() {
  const [notes, setNotes] = useState<Note[]>([
    { id: '1', title: 'Meeting Notes', preview: 'Q3 planning session with the team...', date: 'Today', locked: true },
    { id: '2', title: 'Grocery List', preview: 'Milk, eggs, bread, avocados...', date: 'Yesterday', locked: false },
    { id: '3', title: 'Project Ideas', preview: 'New feature suggestions for Q4...', date: 'Jul 12', locked: true },
    { id: '4', title: 'Workout Log', preview: 'Monday: chest and triceps...', date: 'Jul 11', locked: false },
    { id: '5', title: 'Journal Entry', preview: 'Today was a productive day...', date: 'Jul 10', locked: false },
  ])
  const [biometricAvailable, setBiometricAvailable] = useState(false)
  const [biometricEnabled, setBiometricEnabled] = useState(false)
  const [hasPin, setHasPin] = useState(false)
  const [unlockedNotes, setUnlockedNotes] = useState<Set<string>>(new Set())

  useEffect(() => {
    (async () => {
      const compatible = await LocalAuthentication.hasHardwareAsync()
      const enrolled = await LocalAuthentication.isEnrolledAsync()
      setBiometricAvailable(compatible && enrolled)
      const stored = await SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY)
      setBiometricEnabled(stored === 'true')
      const pin = await SecureStore.getItemAsync(PIN_KEY)
      setHasPin(!!pin)
    })()
  }, [])

  const authenticate = useCallback(async (): Promise<boolean> => {
    if (biometricEnabled && biometricAvailable) {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Note',
        fallbackLabel: 'Use PIN',
      })
      if (result.success) return true
    }
    if (hasPin) {
      return new Promise((resolve) => {
        Alert.prompt?.(
          'Enter PIN',
          'Enter your note lock PIN',
          async (text: string) => {
            const stored = await SecureStore.getItemAsync(PIN_KEY)
            if (text === stored) resolve(true)
            else {
              Alert.alert('Incorrect PIN', 'Please try again.')
              resolve(false)
            }
          },
          'secure-text'
        )
      })
    }
    return false
  }, [biometricEnabled, biometricAvailable, hasPin])

  const toggleLock = useCallback(async (noteId: string) => {
    setNotes(prev => prev.map(n =>
      n.id === noteId ? { ...n, locked: !n.locked } : n
    ))
    if (!unlockedNotes.has(noteId)) {
      setUnlockedNotes(prev => new Set(prev).add(noteId))
    }
  }, [unlockedNotes])

  const handlePressNote = useCallback(async (note: Note) => {
    if (!note.locked || unlockedNotes.has(note.id)) return
    const authed = await authenticate()
    if (authed) {
      setUnlockedNotes(prev => new Set(prev).add(note.id))
    }
  }, [authenticate, unlockedNotes])

  const setupBiometric = useCallback(async () => {
    if (!biometricAvailable) {
      Alert.alert('Not Available', 'Biometric authentication is not available on this device.')
      return
    }
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Enable biometric lock',
    })
    if (result.success) {
      await SecureStore.setItemAsync(BIOMETRIC_ENABLED_KEY, 'true')
      setBiometricEnabled(true)
      Alert.alert('Enabled', 'Biometric authentication enabled for locked notes.')
    }
  }, [biometricAvailable])

  const setupPin = useCallback(() => {
    Alert.prompt?.(
      'Set PIN',
      'Enter a 4-digit PIN to lock your notes',
      async (text: string) => {
        if (text.length < 4) {
          Alert.alert('Too Short', 'PIN must be at least 4 digits.')
          return
        }
        await SecureStore.setItemAsync(PIN_KEY, text)
        setHasPin(true)
        Alert.alert('PIN Set', 'Note lock PIN has been configured.')
      },
      'secure-text'
    )
  }, [])

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Notes</Text>
        <View style={styles.headerRight}>
          {!biometricEnabled && biometricAvailable && (
            <TouchableOpacity style={styles.setupButton} onPress={setupBiometric}>
              <Text style={styles.setupButtonText}>Setup Face ID</Text>
            </TouchableOpacity>
          )}
          {!hasPin && (
            <TouchableOpacity style={styles.setupButton} onPress={setupPin}>
              <Text style={styles.setupButtonText}>Set PIN</Text>
            </TouchableOpacity>
          )}
          {biometricEnabled && <View style={styles.statusBadge}><Text style={styles.statusText}>🔒</Text></View>}
        </View>
      </View>

      <FlatList
        data={notes}
        keyExtractor={item => item.id}
        renderItem={({ item }) => {
          const isUnlocked = unlockedNotes.has(item.id)
          const showLocked = item.locked && !isUnlocked
          return (
            <TouchableOpacity
              style={styles.noteItem}
              onPress={() => handlePressNote(item)}
              onLongPress={() => toggleLock(item.id)}
            >
              <View style={styles.noteContent}>
                <View style={styles.noteHeader}>
                  <Text style={styles.noteTitle}>
                    {showLocked ? '🔒 Locked Note' : item.title}
                  </Text>
                  <Text style={styles.noteDate}>{item.date}</Text>
                </View>
                <Text style={styles.notePreview} numberOfLines={2}>
                  {showLocked ? 'Tap to unlock with Face ID or PIN' : item.preview}
                </Text>
              </View>
            </TouchableOpacity>
          )
        }}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        contentContainerStyle={styles.list}
      />
      <StatusBar style="light" />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1C1C1E' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 12,
    borderBottomWidth: 0.5, borderBottomColor: '#38383A',
  },
  title: { fontSize: 28, fontWeight: '700', color: '#FFFFFF' },
  headerRight: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  setupButton: {
    paddingVertical: 6, paddingHorizontal: 12, borderRadius: 14,
    backgroundColor: '#2C2C2E',
  },
  setupButtonText: { fontSize: 13, color: '#007AFF', fontWeight: '500' },
  statusBadge: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#2C2C2E', alignItems: 'center', justifyContent: 'center' },
  statusText: { fontSize: 14 },
  list: { paddingTop: 8 },
  noteItem: { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 14 },
  noteContent: { flex: 1 },
  noteHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  noteTitle: { fontSize: 16, fontWeight: '600', color: '#FFFFFF' },
  noteDate: { fontSize: 12, color: '#636366' },
  notePreview: { fontSize: 14, color: '#8E8E93', lineHeight: 19 },
  separator: { height: 0.5, backgroundColor: '#38383A', marginLeft: 16 },
})
