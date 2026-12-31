package `in`.evorez.ai

import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Test
import org.junit.runner.RunWith

/** Phase 2: verify data restored after the CI host force-stopped the app. */
@RunWith(AndroidJUnit4::class)
class EvorezRestorePhaseTest : EvorezDeviceSmokeBase() {
  @Test
  fun b_restoredConversationAndModelAfterExternalColdLaunch() {
    launchApp()
    awaitDescription("Conversation: Persistence probe", 30_000)
    awaitDescription("Open menu")
    screenshot("06-chat-after-cold-relaunch")

    // The pinned model must be restored as the active selection, not merely
    // appear as an available row in the picker.
    click("Open menu")
    click("Choose model")
    click("Cloud models")
    val restoredModel = awaitDescription("emulator-test-model")
    if (!restoredModel.isSelected()) {
      throw AssertionError("Persisted model was not restored as selected")
    }
    screenshot("07-model-restored")
    click("Close model picker")
  }
}
