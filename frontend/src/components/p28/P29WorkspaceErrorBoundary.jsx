import React from "react";

export default class P29WorkspaceErrorBoundary
  extends React.Component {

  constructor(props) {
    super(props);

    this.state = {
      failed: false,
      attempt: 0
    };

    this.retry = this.retry.bind(this);
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    console.error(
      `[LBHT Workspace] ${this.props.workspace || "Workspace"}`,
      error,
      info?.componentStack
    );
  }

  retry() {
    this.setState(previous => ({
      failed: false,
      attempt: previous.attempt + 1
    }));
  }

  render() {
    if (this.state.failed) {
      return (
        <section
          className="p28-empty-state"
          role="alert"
          style={{
            padding: "24px",
            minHeight: "180px"
          }}
        >
          <span>{this.props.workspace || "Workspace"}</span>

          <h2>This workspace could not be displayed.</h2>

          <p>
            You can retry this workspace without
            restarting your draft.
          </p>

          <div style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "10px"
          }}>
            <button
              type="button"
              className="p28-button p28-button--gold"
              onClick={this.retry}
            >
              Retry workspace
            </button>

            {typeof this.props.onClose === "function" ? (
              <button
                type="button"
                className="p28-button"
                onClick={this.props.onClose}
              >
                Return to draft
              </button>
            ) : null}
          </div>
        </section>
      );
    }

    return (
      <React.Fragment key={this.state.attempt}>
        {this.props.children}
      </React.Fragment>
    );
  }
}