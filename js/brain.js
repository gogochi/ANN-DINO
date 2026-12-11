/*
* @Author: Aman Priyadarshi
* @Date:   2016-04-12 22:24:38
*
* Controller: connects the network, the game and the training panel.
* The panel walks through three steps:
*   1. "我來示範": a human plays and the moves are recorded.
*   2. "用示範資料訓練": the recording is trained on in one go.
*   3. "請 AI 玩看看": the network plays; with "線上學習" (online learning) on it also learns
*      from each crash (the original rule), which is all it has without a demo.
* Each model remembers its input encoding (see js/ai/features.js): the crash
* rule only works on raw inputs, demo training only on scaled inputs.
*/

'use strict';
function startGame(runner)
{
    var AI = window.TRexAI;
    var Network = window.synaptic.Network;
    var Perceptron = window.synaptic.Architect.Perceptron;

    var LAYER_SIZES = [3, 20, 20, 2];
    var CRASH_LEARNING_RATE = 0.03;
    var DEMO_TRAINING = { epochs: 30, rate: 0.03, positiveRatio: 0.5 };
    var DECISION_INTERVAL_MS = 50;          // game time between AI decisions
    var DEMO_DISCARD_BEFORE_CRASH_MS = 1000; // moves that led into a crash are dropped
    var AUTOSAVE_MIN_INTERVAL_MS = 5000;
    var DEMO_RENDER_INTERVAL_MS = 250;
    var STORAGE_KEY = 'trex-ai-model';
    var DEMO_STORAGE_KEY = 'trex-ai-demo';
    var KEY = { JUMP: 38, DUCK: 40 };
    var INITIAL_PARAMS = [0, 0, 1];

    var state = {
        mode: 'demo',
        // Off by default: the scores then show only what the demo taught,
        // so different people's demos can be compared fairly.
        isLearning: false,
        autoSave: true,
        isTraining: false,
        trainingProgress: 0,
        evaluation: null,
        network: createNetwork(),
        encoding: AI.features.RAW_ENCODING,
        stats: AI.scoreStats.createStats(),
        recorder: AI.demoRecorder.createRecorder(),
        lastSavedAt: null,
        demoSaveNote: ''
    };

    // Game-loop bookkeeping, updated every step; not shown in the panel.
    var gameClock = 0;
    var sinceDecision = 0;
    var lastParams = INITIAL_PARAMS;     // what the AI saw at its last jump or drop
    var lastRealParams = INITIAL_PARAMS; // what the AI saw at its last decision
    var lastAutoSaveAt = 0;
    var lastDemoSaveAt = 0;
    var savedSamples = state.recorder.samples; // sample lists are never mutated: same array = nothing new to save
    var demoRenderPending = false;

    var store = AI.modelStore.createTextStore(safeLocalStorage(), STORAGE_KEY);
    var demoStore = AI.modelStore.createTextStore(safeLocalStorage(), DEMO_STORAGE_KEY);
    var panel = AI.panel.createPanel(document.getElementById('ai-panel'), {
        onModeChange: setMode,
        onSpeedChange: setSpeed,
        onLearningChange: function (isLearning) { update({ isLearning: isLearning }); },
        onAutoSaveChange: function (autoSave) { update({ autoSave: autoSave }); },
        onImport: importModel,
        onAction: runAction
    }, AI.scoreStats.MAX_RECENT_RUNS);

    /**
     * Makes the network run synaptic's plain Neuron code (Neuron.prototype.
     * activate / propagate) instead of the code synaptic compiles on first
     * use, so changes made to js/synaptic.js, as in the class exercises,
     * take effect. The network is small, so the speed difference does not matter.
     * @template T
     * @param {T} network freshly created, not shared yet
     * @returns {T}
     */
    function usePlainMath(network) {
        network.setOptimize(false);
        return network;
    }

    function createNetwork() {
        return usePlainMath(new Perceptron(LAYER_SIZES[0], LAYER_SIZES[1], LAYER_SIZES[2], LAYER_SIZES[3]));
    }

    function encode(params) {
        return AI.features.encoderFor(state.encoding)(params);
    }

    function forgetLastMoves() {
        lastParams = INITIAL_PARAMS;
        lastRealParams = INITIAL_PARAMS;
    }

    function safeLocalStorage() {
        try {
            return window.localStorage;
        } catch (err) {
            return null;
        }
    }

    function update(changes) {
        state = Object.assign({}, state, changes);
        panel.render(viewModel());
    }

    function viewModel() {
        var demoCounts = AI.demoRecorder.countSamples(state.recorder);
        var readiness = AI.trainer.checkReadiness(demoCounts);
        var isTrainedOnDemo = state.encoding === AI.features.SCALED_ENCODING;
        return {
            mode: state.mode,
            timeScale: runner.timeScale,
            isLearning: state.isLearning,
            autoSave: state.autoSave,
            isTraining: state.isTraining,
            trainingProgress: state.trainingProgress,
            evaluation: state.evaluation,
            encoding: state.encoding,
            replacesNetworkOnTrain: !isTrainedOnDemo,
            isTrainedOnDemo: isTrainedOnDemo,
            nextStep: AI.trainer.suggestNextStep(demoCounts, isTrainedOnDemo),
            readiness: readiness,
            stats: state.stats,
            average: AI.scoreStats.averageRecent(state.stats, AI.scoreChart.AVERAGE_WINDOW),
            demoCounts: demoCounts,
            canTrain: readiness.ok,
            isDemoFull: state.recorder.isFull,
            savedAtText: state.lastSavedAt ? '上次儲存 ' + clockTime(state.lastSavedAt) : '尚未儲存',
            demoSavedText: state.autoSave
                ? state.demoSaveNote
                : '自動存檔已關閉，示範紀錄只保留到關閉頁面為止。'
        };
    }

    function clockTime(date) {
        return date.toLocaleTimeString('zh-TW', { hour12: false });
    }

    // ---- Playing -----------------------------------------------------------

    function pressKey(keyCode)
    {
        // Same synthetic touch events as the original AI used.
        var noop = function () {};
        runner.onKeyDown({ keyCode: keyCode, type: 'touchstart', preventDefault: noop });
        runner.onKeyUp({ keyCode: keyCode, type: 'touchend', preventDefault: noop });
    }

    function isGameOn()
    {
        return runner.activated && !runner.crashed && runner.runningTime > runner.config.CLEAR_TIME;
    }

    function act(params)
    {
        var output = state.network.activate(encode(params));
        var action = AI.policy.decideAction(output, runner.tRex.jumping);
        if (action === 'jump') {
            pressKey(KEY.JUMP);
            lastParams = params;
        } else if (action === 'duck') {
            pressKey(KEY.DUCK);
            lastParams = params;
        }
        lastRealParams = params;
    }

    function recordDemoFrame(params)
    {
        state = Object.assign({}, state, { recorder: AI.demoRecorder.observe(state.recorder, {
            time: gameClock,
            params: params,
            isJumping: runner.tRex.jumping
        }) });
        if (!demoRenderPending) {
            demoRenderPending = true;
            setTimeout(function () {
                demoRenderPending = false;
                panel.render(viewModel());
            }, DEMO_RENDER_INTERVAL_MS);
        }
    }

    function onStep(deltaTime)
    {
        if (!isGameOn()) {
            return;
        }
        gameClock += deltaTime;
        var params = AI.features.readGameParams(runner);

        if (state.mode === 'demo') {
            recordDemoFrame(params);
            return;
        }
        sinceDecision += deltaTime;
        if (sinceDecision < DECISION_INTERVAL_MS || !params) {
            return;
        }
        sinceDecision = 0;
        act(params);
    }

    function learnFromCrash()
    {
        var plan = AI.policy.planCrashLessons({
            wasAirborne: runner.tRex.jumpVelocity > 0 || runner.tRex.jumping,
            lastParams: lastParams,
            lastRealParams: lastRealParams
        });
        AI.policy.applyLessons(state.network, plan.lessons, CRASH_LEARNING_RATE, encode);
        lastParams = plan.lastParams;
    }

    function onCrash()
    {
        var score = runner.distanceMeter.getActualDistance(Math.ceil(runner.distanceRan));

        // Human runs are not the model's scores, so they are only reported.
        if (state.mode === 'demo') {
            update({ recorder: AI.demoRecorder.discardAfter(state.recorder, gameClock - DEMO_DISCARD_BEFORE_CRASH_MS) });
            panel.showMessage('示範這局 ' + score + ' 分。撞到前 1 秒的動作不列入示範。', 'info');
            autoSaveDemoIfDue();
            return;
        }
        if (state.isLearning && !state.isTraining) {
            learnFromCrash();
        }
        update({ stats: AI.scoreStats.recordRun(state.stats, score) });
        autoSaveIfDue();
        setTimeout(restartIfCrashed, 0);
    }

    function restartIfCrashed()
    {
        if (state.mode === 'ai' && runner.crashed) {
            runner.restart();
        }
    }

    function setMode(mode)
    {
        sinceDecision = 0;
        // Sync the recorder with a jump already in progress, so the first demo
        // frame is not mistaken for the player starting a jump.
        var recorder = AI.demoRecorder.observe(state.recorder, {
            time: gameClock,
            params: null,
            isJumping: runner.tRex.jumping
        });
        var wasDemo = state.mode === 'demo';
        // People cannot react fast enough to demonstrate at fast-forward.
        if (mode === 'demo' && runner.timeScale !== 1) {
            runner.setTimeScale(1);
        }
        update({ mode: mode, recorder: recorder });
        if (wasDemo && mode !== 'demo' && state.autoSave) {
            saveDemo();
        }
        restartIfCrashed();
    }

    function setSpeed(scale)
    {
        runner.setTimeScale(scale);
        panel.render(viewModel());
    }

    // ---- Training from the demo --------------------------------------------

    function trainFromDemo()
    {
        if (state.isTraining) {
            return;
        }
        var readiness = AI.trainer.checkReadiness(AI.demoRecorder.countSamples(state.recorder));
        if (!readiness.ok) {
            panel.showMessage(readiness.reason, 'warning');
            return;
        }
        // A self-taught network uses raw inputs, which demo training cannot
        // learn from, so it gets a fresh scaled-input network. Training runs on
        // a separate network that replaces the current one only on success, so
        // autosave never stores a half-trained network.
        var baseNetwork = state.network;
        var isFresh = state.encoding !== AI.features.SCALED_ENCODING;
        var network = isFresh ? createNetwork() : usePlainMath(baseNetwork.clone());
        var samples = state.recorder.samples;
        var set = AI.trainer.buildTrainingSet(samples, {
            encode: AI.features.encoderFor(AI.features.SCALED_ENCODING),
            positiveRatio: DEMO_TRAINING.positiveRatio,
            rng: Math.random
        });
        update({ isTraining: true, trainingProgress: 0, evaluation: null });
        panel.showMessage('訓練中……完成後才會換上新的網路。', 'info');

        AI.trainer.trainAsync(network, set, {
            epochs: DEMO_TRAINING.epochs,
            rate: DEMO_TRAINING.rate,
            onProgress: function (epoch, epochs) { update({ trainingProgress: epoch / epochs }); }
        }).then(function () {
            finishTraining(network, baseNetwork, samples);
        }).catch(function (err) {
            console.error('[T-Rex AI] training failed:', err);
            update({ isTraining: false });
            panel.showMessage('訓練失敗，原本的網路沒有變動：' + err.message, 'error');
        });
    }

    function finishTraining(network, baseNetwork, samples)
    {
        if (state.network !== baseNetwork) {
            update({ isTraining: false });
            panel.showMessage('訓練期間模型被換掉了，這次訓練結果沒有使用。', 'warning');
            return;
        }
        var evaluation = AI.trainer.evaluate(network, samples, AI.features.encoderFor(AI.features.SCALED_ENCODING));
        forgetLastMoves();
        update({
            network: network,
            encoding: AI.features.SCALED_ENCODING,
            isTraining: false,
            evaluation: evaluation
        });
        panel.showMessage('訓練完成。按 ③「請 AI 玩看看」看它能拿幾分。', 'success');
        if (state.autoSave) {
            saveModel(false);
        }
    }

    // ---- Saving and loading ------------------------------------------------

    function saveDemo()
    {
        if (state.recorder.samples === savedSamples) {
            return;
        }
        var recorder = state.recorder;
        var result = demoStore.save(AI.demoRecorder.serializeSamples(recorder));
        if (result.ok) {
            savedSamples = recorder.samples;
            update({ demoSaveNote: '示範紀錄已自動存檔 ' + clockTime(new Date()) });
            return;
        }
        update({ demoSaveNote: '示範紀錄無法存檔：' + result.error });
    }

    function autoSaveDemoIfDue()
    {
        var now = Date.now();
        if (!state.autoSave || now - lastDemoSaveAt < AUTOSAVE_MIN_INTERVAL_MS) {
            return;
        }
        lastDemoSaveAt = now;
        saveDemo();
    }

    function clearDemo()
    {
        var cleared = demoStore.clear();
        var recorder = AI.demoRecorder.clearSamples(state.recorder);
        savedSamples = recorder.samples;
        update({ recorder: recorder, evaluation: null, demoSaveNote: '' });
        panel.showMessage(cleared.ok ? '已清除示範資料。' : '已清除示範資料，但刪除存檔失敗：' + cleared.error,
            cleared.ok ? 'info' : 'warning');
    }

    function restoreDemo()
    {
        var saved = demoStore.load();
        if (!saved.ok) {
            if (!saved.empty) {
                update({ demoSaveNote: '讀不到上次的示範紀錄：' + saved.error });
            }
            return;
        }
        var parsed = AI.demoRecorder.parseSamples(saved.text, { maxSamples: state.recorder.maxSamples });
        if (!parsed.ok) {
            update({ demoSaveNote: '讀不到上次的示範紀錄：' + parsed.error });
            return;
        }
        var recorder = AI.demoRecorder.restoreRecorder(parsed.samples, { maxSamples: state.recorder.maxSamples });
        savedSamples = recorder.samples;
        update({
            recorder: recorder,
            demoSaveNote: parsed.skipped > 0
                ? '已載入上次的示範紀錄（略過 ' + parsed.skipped + ' 筆損壞的資料）'
                : '已載入上次的示範紀錄'
        });
    }

    function currentModelText()
    {
        return AI.modelStore.serializeModel({
            networkJson: state.network.toJSON(),
            stats: state.stats,
            inputEncoding: state.encoding,
            savedAt: new Date().toISOString()
        });
    }

    function saveModel(isManual)
    {
        var result = store.save(currentModelText());
        if (result.ok) {
            update({ lastSavedAt: new Date() });
            if (isManual) {
                panel.showMessage('模型已儲存在這個瀏覽器。', 'success');
            }
            return true;
        }
        update({ autoSave: false });
        panel.showMessage('無法儲存（已關閉自動存檔）：' + result.error, 'error');
        return false;
    }

    function autoSaveIfDue()
    {
        var now = Date.now();
        if (!state.autoSave || now - lastAutoSaveAt < AUTOSAVE_MIN_INTERVAL_MS) {
            return;
        }
        lastAutoSaveAt = now;
        saveModel(false);
    }

    function hasUsableOutput(network)
    {
        var output = network.activate([0.5, 0.5, 0.5]);
        return output.length === LAYER_SIZES[LAYER_SIZES.length - 1] &&
            Array.prototype.every.call(output, Number.isFinite);
    }

    function parseSavedAt(value)
    {
        var date = typeof value === 'string' ? new Date(value) : null;
        return date && Number.isFinite(date.getTime()) ? date : null;
    }

    /**
     * @param {string} text model file contents
     * @param {string} successMessage
     * @param {boolean} isFromStorage loaded from this browser's save, so it is already saved
     * @returns {boolean} whether the model was loaded
     */
    function applyModelText(text, successMessage, isFromStorage)
    {
        var parsed = AI.modelStore.parseModel(text, {
            inputEncodings: AI.features.ENCODINGS,
            layerSizes: LAYER_SIZES
        });
        if (!parsed.ok) {
            panel.showMessage('無法載入模型：' + parsed.error, 'error');
            return false;
        }
        var network;
        try {
            network = usePlainMath(Network.fromJSON(parsed.model.network));
        } catch (err) {
            console.error('[T-Rex AI] model rebuild failed:', err);
            panel.showMessage('無法載入模型：網路資料無法重建', 'error');
            return false;
        }
        if (!hasUsableOutput(network)) {
            panel.showMessage('無法載入模型：網路輸出不正常', 'error');
            return false;
        }
        var stats = AI.scoreStats.restoreStats(parsed.model.stats);
        forgetLastMoves();
        update({
            network: network,
            encoding: parsed.model.inputEncoding,
            stats: stats,
            lastSavedAt: isFromStorage ? parseSavedAt(parsed.model.savedAt) : state.lastSavedAt
        });
        panel.showMessage(successMessage + '（' + stats.runs + ' 局，最高 ' + stats.best + ' 分）', 'success');
        return true;
    }

    function exportModel()
    {
        var stamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
        var url = URL.createObjectURL(new Blob([currentModelText()], { type: 'application/json' }));
        var link = document.createElement('a');
        link.href = url;
        link.download = 'trex-model-' + stamp + '.json';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        panel.showMessage('已匯出 ' + link.download, 'success');
    }

    function importModel(file)
    {
        if (file.size > AI.modelStore.MAX_MODEL_CHARS) {
            panel.showMessage('無法載入模型：檔案太大，不是這個遊戲的模型', 'error');
            return;
        }
        file.text().then(function (text) {
            if (applyModelText(text, '已匯入 ' + file.name, false) && state.autoSave) {
                saveModel(false);
            }
        }).catch(function (err) {
            console.error('[T-Rex AI] import failed:', err);
            panel.showMessage('讀取檔案失敗：' + err.message, 'error');
        });
    }

    function resetModel()
    {
        var cleared = store.clear();
        forgetLastMoves();
        update({
            network: createNetwork(),
            encoding: AI.features.RAW_ENCODING,
            stats: AI.scoreStats.createStats(),
            evaluation: null,
            lastSavedAt: null
        });
        panel.showMessage(cleared.ok ? '已重置：換成全新的網路，成績歸零。' : '已重置，但清除存檔失敗：' + cleared.error,
            cleared.ok ? 'success' : 'warning');
    }

    function runAction(action)
    {
        var actions = {
            train: trainFromDemo,
            clearDemo: clearDemo,
            save: function () { saveModel(true); },
            exportModel: exportModel,
            reset: resetModel
        };
        if (actions[action]) {
            actions[action]();
        }
    }

    // ---- Start-up ----------------------------------------------------------

    // Keep Space and the arrows from scrolling the page while playing.
    document.addEventListener('keydown', function (event) {
        var isGameKey = event.keyCode === 32 || event.keyCode === 38 || event.keyCode === 40;
        if (isGameKey && (event.target === document.body || event.target === document.documentElement)) {
            event.preventDefault();
        }
    });

    window.addEventListener('pagehide', function () {
        if (state.autoSave) {
            store.save(currentModelText());
            saveDemo();
        }
    });

    runner.setHooks({ onStep: onStep, onCrash: onCrash });
    panel.render(viewModel());
    restoreDemo();

    var saved = store.load();
    if (saved.ok) {
        applyModelText(saved.text, '已載入上次儲存的模型', true);
    } else if (!saved.empty) {
        panel.showMessage('讀不到上次的存檔：' + saved.error, 'warning');
    }
}
