<html>
  <head>
    <script src="https://ajax.googleapis.com/ajax/libs/jquery/3.2.1/jquery.min.js"></script>
    <style>
        body {
            font-family: Arial, sans-serif;
            margin: 0;
            padding: 20px;
            background: #ffffff;
        }
        .head-img {
            max-width: 200px;
        }
        button {
            padding: 10px 15px;
            margin: 5px;
            font-size: 14px;
            cursor: pointer;
        }
    </style>

    <script type="text/javascript">
      var metadata;
      var farmId;
      var tokenId;
      var agentId;
      var host;
      var callMetadata;
      var callStatus;
      var callId;
      var disclaimerAcknowledged = false; 
      var disclaimerShownForCall = null;  
      var interactionTabGated = false;   
      var interactionTabEnforceTimer = null;
      var inboundNavigatedForCall = null; 
      var outboundInternalNavigatedForCall = null; 

      function errorCallback() {
        console.error('error');
      }

      function ConsoleWrapper(message) {
          console.log("----------------------------------------------");
          console.log(message);
          console.log("----------------------------------------------");
      }

      function requester(url,callback,method,formdata,error, headerObj){
        webRequest =new XMLHttpRequest;
        webRequest.open(method||'get',url);
        webRequest.setRequestHeader("Content-Type", "application/json");
        if (headerObj) {
          for (key in headerObj) 
          {
            if (headerObj.hasOwnProperty(key)) {
              webRequest.setRequestHeader(key, headerObj[key]);
            }
          }
        }
        webRequest.withCredentials = true;
        webRequest.onload=callback;
        webRequest.onerror=error;
        webRequest.send(formdata||null);
      }

      function loginCallback(){
        console.log(this.responseText);
        metadata = JSON.parse(this.responseText);
        
        agentId = metadata.userId;
        farmId = metadata.context.farmId;
        tokenId = metadata.tokenId;
        host = metadata.metadata.dataCenters[0].apiUrls[0].host;

        console.info('------------------------------')
        console.info(metadata);
        console.info('------------------------------')
        getCalls();
      }

      function getCallsCallback() {
        callMetadata = JSON.parse(this.responseText);
        if (callMetadata.length > 0) {
          callId = callMetadata[0]["id"];
          callStatus = callMetadata[0]["state"];
          const callType = callMetadata[0]["callType"];
          console.log('*******************************************************');
          console.log("Call status:", callStatus, "callType:", callType);
          console.log('*******************************************************');

          if (callStatus == "TALKING") {
            if (callType === 'INBOUND') {
              hideDisclaimerModal();
              unGateInteractionTab();
              showInteractionTab();
              if (inboundNavigatedForCall !== callId) {
                try {
                  window.parent.jQuery('span:contains("Interaction")').trigger('click');
                } catch (err) {
                  console.warn('Unable to navigate to Interaction tab (inbound):', err);
                }
                inboundNavigatedForCall = callId;
              }
            } else {
              var rawNumber = callMetadata[0]["remoteNumber"] || callMetadata[0]["dnis"] || callMetadata[0]["ani"] || "";
              var dialedDigits = (rawNumber || "").toString().replace(/\D/g, "");
              var isFive9Loopback = dialedDigits.indexOf('599') === 0;
              var isInternalOutbound = (dialedDigits.length === 0) || (dialedDigits.length < 10) || isFive9Loopback;

              if (isInternalOutbound) {
                hideDisclaimerModal();
                unGateInteractionTab();
                showInteractionTab();
                if (outboundInternalNavigatedForCall !== callId) {
                  try {
                    window.parent.jQuery('span:contains("Interaction")').trigger('click');
                  } catch (err) {
                    console.warn('Unable to navigate to Interaction tab (internal outbound):', err);
                  }
                  outboundInternalNavigatedForCall = callId;
                }
              } else {
                if (disclaimerShownForCall !== callId) {
                  gateInteractionTab();
                  hideInteractionTab();
                  playCallConnectAudio();
                  showDisclaimerModal();
                  disclaimerShownForCall = callId;
                  disclaimerAcknowledged = false;
                }
              }
            }
          } else {
            setTimeout(getCalls, 500);  
          }
        } else {
          console.log("No calls found...trying again.");
          disclaimerAcknowledged = false;
          disclaimerShownForCall = null;
          inboundNavigatedForCall = null;
          outboundInternalNavigatedForCall = null;
          hideDisclaimerModal();
          unGateInteractionTab();
          showInteractionTab();
          setTimeout(getCalls, 500);  
        }
      }

      function errorhandler(e){
        console.log('--Error--',this.type);
        console.log('this: ',this);
        console.log('Event: ',e)     
      }

      function getMetadata(){
        console.log('Get Metadata---------------------------------');
        requester('https://app.five9.com:443/appsvcs/rs/svc/auth/metadata',loginCallback,'GET',null,null,errorCallback);
        
 
      }

      function getCalls(){
        console.log('Get Calls---------------------------------');
        console.log('agentId: ' + agentId + ', farmId: ' + farmId + ', tokenId: ' + tokenId + ' host: ' + host + ' callId: ' + callId);
        let url = `https://${host}/appsvcs/rs/svc/agents/${agentId}/interactions/calls`;
        requester(url,getCallsCallback,'GET',null,null,errorCallback);

      }
      

    </script>


    <script>
        jQuery = window.parent.$;
        $(document).ready(function () {
            getMetadata();
            $(document).on('click', '#ackDisclaimerBtn', handleDisclaimerConfirm);
        });
    </script>

    <script type="text/javascript">
      function gateInteractionTab() {
        if (interactionTabGated) return;
        interactionTabGated = true;
        try {
          window.parent.jQuery(document).on('click.agentGate', 'span:contains("Interaction")', function (e) {
            if (!disclaimerAcknowledged) {
              e.stopImmediatePropagation();
              e.preventDefault();
              showDisclaimerModal();
              return false;
            }
          });
        } catch (err) {
          console.warn('Unable to gate Interaction tab:', err);
        }

        if (!interactionTabEnforceTimer) {
          interactionTabEnforceTimer = setInterval(function() {
            if (!disclaimerAcknowledged) {
              hideInteractionTab();
            }
          }, 300);
        }
      }

      function unGateInteractionTab() {
        if (!interactionTabGated) return;
        interactionTabGated = false;
        try {
          window.parent.jQuery(document).off('click.agentGate', 'span:contains("Interaction")');
        } catch (err) {
          console.warn('Unable to un-gate Interaction tab:', err);
        }
        if (interactionTabEnforceTimer) {
          clearInterval(interactionTabEnforceTimer);
          interactionTabEnforceTimer = null;
        }
      }

      function showDisclaimerModal() {
        const modal = document.getElementById('disclaimerModal');
        if (modal) {
          modal.style.display = 'flex';
        }
      }

      function hideDisclaimerModal() {
        const modal = document.getElementById('disclaimerModal');
        if (modal) {
          modal.style.display = 'none';
        }
      }

      function hideInteractionTab() {
        try {
          const $p = window.parent.jQuery;
          $p('a:has(span.tab-dropdown-label:contains("Interaction"))')
            .attr('aria-disabled', 'true')
            .css({ 'pointer-events': 'none', 'opacity': 0.4, 'display': 'none' });
        } catch (err) {
          console.warn('Unable to hide Interaction tab:', err);
        }
      }

      function showInteractionTab() {
        try {
          const $p = window.parent.jQuery;
          $p('a:has(span.tab-dropdown-label:contains("Interaction"))')
            .removeAttr('aria-disabled')
            .css({ 'pointer-events': '', 'opacity': '', 'display': '' });
        } catch (err) {
          console.warn('Unable to show Interaction tab:', err);
        }
      }

      function playCallConnectAudio() {
        var audio = document.getElementById('callConnectAudio');
        if (!audio) return;
        try {
          if (typeof audio.volume === 'number') {
            audio.volume = 0.1;
          }
          audio.currentTime = 0;
          var p = audio.play();
          if (p && typeof p.then === 'function') {
            p.catch(function(err){ console.warn('Audio play blocked or failed:', err); });
          }
        } catch (err) {
          console.warn('Unable to play audio:', err);
        }
      }

      function handleDisclaimerConfirm() {
        disclaimerAcknowledged = true;
        hideDisclaimerModal();
        unGateInteractionTab();
        showInteractionTab();
        try {
          window.parent.jQuery('span:contains("Interaction")').trigger('click');
        } catch (err) {
          console.warn('Unable to navigate to Interaction tab:', err);
        }
      }
    </script>
  </head>
  <body>
    <div id="disclaimerModal" style="display:none; align-items:center; justify-content:center; position:fixed; inset:0; background:rgba(0,0,0,0.5); z-index:99999;">
      <div style="background:#fff; padding:20px; max-width:520px; width:90%; border-radius:8px; box-shadow:0 10px 30px rgba(0,0,0,0.2); text-align:center;">
        <h2 style="margin-top:0; color:#b22222;">Important Reminder</h2>
        <p style="font-size:16px; line-height:1.4; margin: 10px 0 20px;">
          Before proceeding with this call, you MUST state the required disclaimer to the customer.
        </p>
        <div style="margin:12px 0 20px; padding:12px 14px; border:2px solid #b22222; background:#fff5f5; border-radius:6px; text-align:left;">
          <div style="font-weight:700; font-size:16px; color:#b22222; text-transform:uppercase; letter-spacing:0.4px;">Required Disclaimer</div>
          <div style="margin-top:8px; font-size:18px; font-weight:700; color:#111; line-height:1.35;">
            "All calls are monitored or recorded for quality and training purposes."
          </div>
        </div>
        <button id="ackDisclaimerBtn" style="background:#1e7e34; color:#fff; border:none; border-radius:4px; padding:10px 14px; font-size:14px; cursor:pointer;">
          I have stated the disclaimer
        </button>
      </div>
    </div>
    <audio id="callConnectAudio" preload="auto" src="https://disclaimer-audio.pages.dev/disclaimer.wav"></audio>
  </body>
</html>a
