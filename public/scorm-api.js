/* ==========================================================================
   pipwerks SCORM API Wrapper for JavaScript (SCORM 1.2)
   MIT License - http://pipwerks.com
   ========================================================================== */
(function (root) {
  var pipwerks = root.pipwerks || {};
  pipwerks.UTILS = {};
  pipwerks.debug = { isActive: false };

  pipwerks.SCORM = {
    version: '1.2',
    handleCompletionStatus: false,
    handleExitMode: false,
    API: { handle: null, isFound: false },
    connection: { isActive: false },
    data: { completionStatus: null, exitStatus: null },
    debug: {}
  };

  pipwerks.SCORM.isAvailable = function () {
    return true;
  };

  pipwerks.SCORM.API.find = function (win) {
    var API = null;
    var findAttempts = 0;
    var findAttemptLimit = 500;
    var traceMsgPrefix = 'SCORM.API.find';

    while (!win.API && win.parent && win.parent !== win && findAttempts <= findAttemptLimit) {
      findAttempts++;
      win = win.parent;
    }

    if (win.API) {
      API = win.API;
    } else {
      pipwerks.UTILS.trace(traceMsgPrefix + ': API not found.');
    }

    return API;
  };

  pipwerks.SCORM.API.get = function () {
    var API = null;
    var win = window;
    var find = pipwerks.SCORM.API.find;

    API = find(win);

    if (!API && win.opener !== null && typeof win.opener !== 'undefined') {
      try {
        API = find(win.opener);
      } catch (e) {
        API = null;
      }
    }

    if (!API && win.top && win.top.opener !== null && typeof win.top.opener !== 'undefined') {
      try {
        API = find(win.top.opener);
      } catch (e) {
        API = null;
      }
    }

    if (API) {
      pipwerks.SCORM.API.isFound = true;
    }

    return API;
  };

  pipwerks.SCORM.API.getHandle = function () {
    var API = pipwerks.SCORM.API;
    if (!API.handle && !API.isFound) {
      API.handle = API.get();
    }
    return API.handle;
  };

  pipwerks.SCORM.init = function () {
    var success = false;
    var scorm = pipwerks.SCORM;
    var API = scorm.API.getHandle();

    if (API) {
      if (!scorm.connection.isActive) {
        var result = API.LMSInitialize('');
        success = pipwerks.UTILS.StringToBoolean(result);
        if (success) {
          scorm.connection.isActive = true;
        }
      } else {
        success = true;
      }
    }

    return success;
  };

  pipwerks.SCORM.quit = function () {
    var success = false;
    var scorm = pipwerks.SCORM;

    if (scorm.connection.isActive) {
      var API = scorm.API.getHandle();
      if (API) {
        var result = API.LMSFinish('');
        success = pipwerks.UTILS.StringToBoolean(result);
        if (success) {
          scorm.connection.isActive = false;
        }
      }
    }

    return success;
  };

  pipwerks.SCORM.get = function (parameter) {
    var value = '';
    var scorm = pipwerks.SCORM;

    if (scorm.connection.isActive) {
      var API = scorm.API.getHandle();
      if (API) {
        value = API.LMSGetValue(parameter);
        if (value === null || typeof value === 'undefined') {
          value = '';
        }
      }
    }

    return String(value);
  };

  pipwerks.SCORM.set = function (parameter, value) {
    var success = false;
    var scorm = pipwerks.SCORM;

    if (scorm.connection.isActive) {
      var API = scorm.API.getHandle();
      if (API) {
        var result = API.LMSSetValue(parameter, String(value));
        success = pipwerks.UTILS.StringToBoolean(result);
      }
    }

    return success;
  };

  pipwerks.SCORM.save = function () {
    var success = false;
    var scorm = pipwerks.SCORM;

    if (scorm.connection.isActive) {
      var API = scorm.API.getHandle();
      if (API) {
        var result = API.LMSCommit('');
        success = pipwerks.UTILS.StringToBoolean(result);
      }
    }

    return success;
  };

  pipwerks.SCORM.debug.getCode = function () {
    var API = pipwerks.SCORM.API.getHandle();
    var code = 0;
    if (API) {
      code = parseInt(API.LMSGetLastError(), 10);
    }
    return code;
  };

  pipwerks.SCORM.debug.getInfo = function (errorCode) {
    var API = pipwerks.SCORM.API.getHandle();
    var result = '';
    if (API) {
      result = API.LMSGetErrorString(errorCode);
    }
    return String(result);
  };

  pipwerks.SCORM.debug.getDiagnosticInfo = function (errorCode) {
    var API = pipwerks.SCORM.API.getHandle();
    var result = '';
    if (API) {
      result = API.LMSGetDiagnostic(errorCode);
    }
    return String(result);
  };

  pipwerks.UTILS.StringToBoolean = function (value) {
    var t = typeof value;
    switch (t) {
      case 'object':
      case 'string':
        return /(true|1)/i.test(String(value));
      case 'number':
        return !!value;
      case 'boolean':
        return value;
      default:
        return false;
    }
  };

  pipwerks.UTILS.trace = function (msg) {
    if (pipwerks.debug.isActive && root.console && root.console.log) {
      root.console.log(msg);
    }
  };

  root.pipwerks = pipwerks;
})(window);
