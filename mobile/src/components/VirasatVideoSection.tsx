import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView, VideoSource } from 'expo-video';
import { Play, Pause, Volume2, VolumeX, Sparkles } from 'lucide-react-native';
import { Colors } from '../theme/colors';

const VIRASAT_VIDEO_ASSET = require('../../assets/images/videos/sara-jewellery-video.mp4');

const VIRASAT_VIDEO_SOURCE: VideoSource =
  typeof VIRASAT_VIDEO_ASSET === 'string'
    ? { uri: VIRASAT_VIDEO_ASSET }
    : {
        assetId: VIRASAT_VIDEO_ASSET,
        useCaching: true,
      };

function isPageVisible(): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return true;
  }
  return document.visibilityState === 'visible';
}

function configureWebVideoPlayer(player: ReturnType<typeof useVideoPlayer>) {
  player.muted = true;
  player.loop = true;
  if (isPageVisible()) {
    player.play();
  }
}

function setVideoPlayerMuted(player: ReturnType<typeof useVideoPlayer>, muted: boolean) {
  player.muted = muted;
}

/**
 * Displays the "Virasat by Sara" heritage jewellery video showcase section
 * on the mobile home screen with smooth cached auto-play (muted), looping,
 * and dedicated playback controls.
 */
export const VirasatVideoSection: React.FC = () => {
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const isUserPausedRef = useRef(false);
  const isFocusedRef = useRef(true);

  const player = useVideoPlayer(VIRASAT_VIDEO_SOURCE, (instance) => {
    instance.loop = true;
    instance.muted = true;
    instance.audioMixingMode = 'mixWithOthers';
    instance.bufferOptions = {
      preferredForwardBufferDuration: 30,
      minBufferForPlayback: 4,
      waitsToMinimizeStalling: true,
    };
    if (isPageVisible()) {
      instance.play();
    }
  });

  useFocusEffect(
    useCallback(() => {
      isFocusedRef.current = true;
      if (!isUserPausedRef.current && isPageVisible()) {
        player.play();
      }
      return () => {
        isFocusedRef.current = false;
        player.pause();
      };
    }, [player]),
  );

  useEffect(() => {
    // On Web, the underlying <video> element mounts in VideoView's effect,
    // so we trigger play() once mounted if the page is visible and not paused by user.
    if (Platform.OS === 'web' && !isUserPausedRef.current) {
      configureWebVideoPlayer(player);
    }

    const playingSubscription = player.addListener(
      'playingChange',
      ({ isPlaying: nextPlaying }) => {
        if (nextPlaying) {
          setIsPlaying(true);
        } else if (isUserPausedRef.current) {
          // Only switch UI to paused state when explicitly paused by the user,
          // ignoring brief network buffering stalls on mobile.
          setIsPlaying(false);
        }
      },
    );

    const statusSubscription = player.addListener(
      'statusChange',
      ({ status }) => {
        if (
          status === 'readyToPlay' &&
          !isUserPausedRef.current &&
          isFocusedRef.current &&
          isPageVisible() &&
          !player.playing
        ) {
          player.play();
        }
      },
    );

    const mutedSubscription = player.addListener(
      'mutedChange',
      ({ muted: nextMuted }) => {
        setIsMuted(nextMuted);
      },
    );

    let handleVisibilityChange: (() => void) | null = null;
    let handleUnhandledRejection: ((event: PromiseRejectionEvent) => void) | null = null;

    if (Platform.OS === 'web') {
      if (typeof document !== 'undefined') {
        handleVisibilityChange = () => {
          if (document.visibilityState === 'visible') {
            if (!isUserPausedRef.current && isFocusedRef.current) {
              player.play();
            }
          } else {
            player.pause();
          }
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);
      }

      if (typeof window !== 'undefined') {
        // expo-video's web player calls HTMLMediaElement.play() without catching AbortError
        // when browsers pause muted background video-only media to save power.
        handleUnhandledRejection = (event: PromiseRejectionEvent) => {
          const reason = event.reason as { name?: string; message?: string } | undefined;
          const msg = String(reason?.message ?? '');
          if (
            reason?.name === 'AbortError' &&
            /play\(\) request was interrupted|background media/i.test(msg)
          ) {
            event.preventDefault();
          }
        };
        window.addEventListener('unhandledrejection', handleUnhandledRejection);
      }
    }

    return () => {
      playingSubscription.remove();
      statusSubscription.remove();
      mutedSubscription.remove();
      if (handleVisibilityChange && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (handleUnhandledRejection && typeof window !== 'undefined') {
        window.removeEventListener('unhandledrejection', handleUnhandledRejection);
      }
    };
  }, [player]);

  const handleTogglePlay = useCallback(() => {
    if (player.playing) {
      isUserPausedRef.current = true;
      player.pause();
      setIsPlaying(false);
    } else {
      isUserPausedRef.current = false;
      player.play();
      setIsPlaying(true);
    }
  }, [player]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = !player.muted;
    setVideoPlayerMuted(player, nextMuted);
    setIsMuted(nextMuted);
  }, [player]);

  return (
    <View style={styles.sectionContainer}>
      {/* Luxury Section Header */}
      <View style={styles.sectionHeader}>
        <View style={styles.titleGroup}>
          <Text style={styles.sectionTitle}>VIRASAT BY SARA</Text>
          <Text style={styles.sectionSubtitle}>
            A timeless legacy of royal craftsmanship
          </Text>
        </View>

        <View style={styles.heritagePill}>
          <Sparkles size={11} color={Colors.goldDark} />
          <Text style={styles.heritagePillText}>HERITAGE FILM</Text>
        </View>
      </View>

      {/* Gold-Bordered Video Card */}
      <View style={styles.card}>
        <View style={styles.videoWrapper}>
          <VideoView
            player={player}
            style={styles.video}
            contentFit="cover"
            surfaceType="textureView"
            nativeControls={false}
            allowsPictureInPicture={false}
            playsInline
          />

          {/* Center Play Button shown only when user explicitly pauses */}
          {!isPlaying && (
            <View style={styles.centerOverlay}>
              <TouchableOpacity
                style={styles.centerPlayButton}
                onPress={handleTogglePlay}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Play Virasat by Sara video"
              >
                <Play size={26} color={Colors.charcoal} fill={Colors.charcoal} />
              </TouchableOpacity>
            </View>
          )}

          {/* Bottom Overlay Bar with Title Tag & Controls */}
          <View style={styles.bottomBar}>
            <View style={styles.brandTag}>
              <Sparkles size={12} color={Colors.goldLight} />
              <Text style={styles.brandTagText}>Virasat by Sara</Text>
            </View>

            <View style={styles.controlsGroup}>
              <TouchableOpacity
                style={styles.controlButton}
                onPress={handleTogglePlay}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={isPlaying ? 'Pause video' : 'Play video'}
              >
                {isPlaying ? (
                  <Pause size={16} color={Colors.textInverse} />
                ) : (
                  <Play size={16} color={Colors.textInverse} />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.controlButton}
                onPress={handleToggleMute}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={isMuted ? 'Unmute video' : 'Mute video'}
              >
                {isMuted ? (
                  <VolumeX size={16} color={Colors.goldLight} />
                ) : (
                  <Volume2 size={16} color={Colors.textInverse} />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  sectionContainer: {
    marginTop: 24,
    marginBottom: 4,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  titleGroup: {
    flex: 1,
    marginRight: 12,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.primaryDark,
    letterSpacing: 1.5,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  heritagePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: Colors.goldMuted,
    borderWidth: 1,
    borderColor: Colors.goldBorder,
  },
  heritagePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.goldDark,
    letterSpacing: 1.1,
  },
  card: {
    marginHorizontal: 16,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: Colors.charcoal,
    borderWidth: 1.5,
    borderColor: Colors.gold,
    boxShadow: '0px 6px 18px rgba(26, 24, 21, 0.18)',
    elevation: 6,
  },
  videoWrapper: {
    width: '100%',
    aspectRatio: 16 / 9,
    position: 'relative',
    backgroundColor: Colors.charcoalDark,
  },
  video: {
    width: '100%',
    height: '100%',
  },
  centerOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'box-none',
  },
  centerPlayButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.goldLight,
    borderWidth: 2,
    borderColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 3,
    boxShadow: '0px 4px 12px rgba(0, 0, 0, 0.35)',
    elevation: 6,
  },
  bottomBar: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    pointerEvents: 'box-none',
  },
  brandTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(26, 24, 21, 0.72)',
    borderWidth: 1,
    borderColor: Colors.goldBorder,
  },
  brandTagText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textInverse,
    letterSpacing: 0.4,
  },
  controlsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  controlButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(26, 24, 21, 0.75)',
    borderWidth: 1,
    borderColor: Colors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
